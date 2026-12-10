const productsContainer = document.getElementById("products");
const searchInput = document.getElementById("searchInput");
const categoryFilter = document.getElementById("categoryFilter");

async function loadCategories() {
    try {
        const response = await fetch("/api/catalog/categories");
        const result = await response.json();

        if (!response.ok) throw new Error(result.error || "Could not load categories");

        result.data.forEach(category => {
            const option = document.createElement("option");
            option.value = category.id;
            option.textContent = category.name;
            categoryFilter.appendChild(option);
        });
    } catch (error) {
        console.error("Error loading categories:", error);
    }
}

async function addToCart(productId) {
    try {
        const response = await fetch("/api/cart", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                product_id: productId,
                qty: 1
            })
        });

        const result = await response.json();

        if (response.status === 401) {
            alert("Please log in before adding products to your cart.");
            window.location.href = "/auth/";
            return;
        }

        if (!response.ok) {
            throw new Error(result.error || "Could not add product");
        }

        alert("Product added to cart successfully!");
    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}

async function loadProducts() {
    try {
        const params = new URLSearchParams();

        if (searchInput.value.trim()) {
            params.set("q", searchInput.value.trim());
        }

        if (categoryFilter.value) {
            params.set("category_id", categoryFilter.value);
        }

        const response = await fetch(
            `/api/catalog/products?${params.toString()}`
        );

        const result = await response.json();

        if (!response.ok) throw new Error(result.error || "Could not load products");

        productsContainer.innerHTML = "";

        result.data.forEach(product => {
            const card = document.createElement("div");

            const name = document.createElement("h3");
            name.textContent = product.name;

            const price = document.createElement("p");
            price.textContent = `Price: $${Number(product.price).toFixed(2)}`;

            const stock = document.createElement("p");
            stock.textContent = `Stock: ${product.stock}`;

            const button = document.createElement("button");
            button.textContent = "Add to Cart";
            button.disabled = Number(product.stock) < 1;
            button.addEventListener("click", () => addToCart(product.id));

            card.append(name, price, stock, button);
            productsContainer.appendChild(card);
        });

        if (result.data.length === 0) {
            productsContainer.textContent = "No products found.";
        }
    } catch (error) {
        productsContainer.textContent = "Unable to load products.";
        console.error(error);
    }
}

searchInput.addEventListener("input", loadProducts);
categoryFilter.addEventListener("change", loadProducts);

loadCategories();
loadProducts();