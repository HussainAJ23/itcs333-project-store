<?php
declare(strict_types=1);

/**
 * m1_auth — Authentication module (register / login / logout / me).
 * Contract: contracts/auth.md
 *
 * public/api.php has already started the session and loaded src/db.php and
 * src/http.php. The part of the URL after /api/auth is in $GLOBALS['__route']['rest'].
 *
 * Session contract (other modules rely on this):
 *   $_SESSION['user_id']  (int)    set on login
 *   $_SESSION['username'] (string) set on login
 */

const M1_USERNAME_MAX = 50; // matches users.username VARCHAR(50) in schema.sql

// "/login/" and "/login" are treated the same.
$path   = rtrim($GLOBALS['__route']['rest'] ?? '', '/');
$method = http_method();

// ---------------------------------------------------------------- helpers

/** Look up a user (including the password hash) by username, or null. */
function m1_user_by_username(PDO $pdo, string $username): ?array
{
    $stmt = $pdo->prepare('SELECT id, username, password_hash, is_admin FROM users WHERE username = ?');
    $stmt->execute([$username]);
    $row = $stmt->fetch();
    return $row ?: null;
}

/** Look up a user (without the hash) by id, or null. */
function m1_user_by_id(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT id, username, is_admin FROM users WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

/** The public shape of a user: never expose password_hash. */
function m1_public_user(array $user): array
{
    return [
        'id'       => (int) $user['id'],
        'username' => (string) $user['username'],
        'is_admin' => (int) $user['is_admin'],
    ];
}

/** Read a string field from the JSON body; non-strings count as missing. */
function m1_string_field(array $body, string $key): string
{
    return isset($body[$key]) && is_string($body[$key]) ? $body[$key] : '';
}

// ---------------------------------------------------------------- endpoints

/** POST /api/auth/register */
function m1_register(): void
{
    $body     = json_body();
    $username = trim(m1_string_field($body, 'username'));
    $password = m1_string_field($body, 'password');
    $isAdmin  = !empty($body['is_admin']) ? 1 : 0; // optional, default 0 (per contract)

    $fields = [];
    if ($username === '') {
        $fields['username'] = 'required';
    } elseif (strlen($username) > M1_USERNAME_MAX) {
        $fields['username'] = 'max ' . M1_USERNAME_MAX . ' characters';
    }
    if ($password === '') {
        $fields['password'] = 'required';
    }
    if ($fields) {
        send_error(422, 'VALIDATION', ['fields' => $fields]);
    }

    $pdo = db();
    if (m1_user_by_username($pdo, $username) !== null) {
        send_error(409, 'USERNAME_TAKEN');
    }

    try {
        $id = db_insert_and_get_id($pdo, 'users', [
            'username'      => $username,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT), // bcrypt, "$2y$..."
            'is_admin'      => $isAdmin,
        ]);
    } catch (PDOException $e) {
        // Two requests raced past the check above: the UNIQUE constraint caught it.
        if ($e->getCode() === '23000' || $e->getCode() === '23505') {
            send_error(409, 'USERNAME_TAKEN');
        }
        throw $e;
    }

    send_json(201, ['id' => $id, 'username' => $username, 'is_admin' => $isAdmin]);
}

/** POST /api/auth/login */
function m1_login(): void
{
    $body     = json_body();
    $username = trim(m1_string_field($body, 'username'));
    $password = m1_string_field($body, 'password');

    $user = $username !== '' ? m1_user_by_username(db(), $username) : null;

    // Same error for "no such user" and "wrong password" so attackers
    // can't use login to discover which usernames exist.
    if ($user === null || !password_verify($password, $user['password_hash'])) {
        send_error(401, 'INVALID_CREDENTIALS');
    }

    // New session id on login prevents session fixation attacks.
    session_regenerate_id(true);
    $_SESSION['user_id']    = (int) $user['id'];
    $_SESSION['username']   = (string) $user['username'];
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

    send_json(200, m1_public_user($user) + ['token' => $_SESSION['csrf_token']]);
}

/** POST /api/auth/logout */
function m1_logout(): void
{
    $_SESSION = [];

    // Tell the browser to drop the session cookie too.
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 42000,
            'path'     => $p['path'],
            'domain'   => $p['domain'],
            'secure'   => $p['secure'],
            'httponly' => $p['httponly'],
            'samesite' => $p['samesite'] ?: 'Lax',
        ]);
    }
    session_destroy();

    send_json(200, ['ok' => true]);
}

/** GET /api/auth/me */
function m1_me(): void
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }

    // Re-read from the DB so a deleted user or changed admin flag is reflected.
    $user = m1_user_by_id(db(), (int) $_SESSION['user_id']);
    if ($user === null) {
        $_SESSION = [];
        send_error(401, 'AUTH_REQUIRED');
    }

    send_json(200, m1_public_user($user));
}

// ---------------------------------------------------------------- router

$routes = [
    '/register' => ['POST' => 'm1_register'],
    '/login'    => ['POST' => 'm1_login'],
    '/logout'   => ['POST' => 'm1_logout'],
    '/me'       => ['GET'  => 'm1_me'],
];

if (!isset($routes[$path])) {
    send_error(404, 'NOT_FOUND');
}
if (!isset($routes[$path][$method])) {
    header('Allow: ' . implode(', ', array_keys($routes[$path])));
    send_error(405, 'METHOD_NOT_ALLOWED');
}

$routes[$path][$method]();
