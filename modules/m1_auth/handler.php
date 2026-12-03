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

// ---------------------------------------------------------------- router

$routes = [
    '/register' => ['POST' => 'm1_register'],
];

if (!isset($routes[$path])) {
    send_error(404, 'NOT_FOUND');
}
if (!isset($routes[$path][$method])) {
    header('Allow: ' . implode(', ', array_keys($routes[$path])));
    send_error(405, 'METHOD_NOT_ALLOWED');
}

$routes[$path][$method]();
