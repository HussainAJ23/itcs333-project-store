const productsContainer = document.getElementById("products");
const searchInput = document.getElementById("searchInput");
const categoryFilter = document.getElementById("categoryFilter");

async function loadCategories() {
    try {
        const response = await fetch("/api/catalog/categories");
        const result = await response.json();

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

        productsContainer.innerHTML = "";

        result.data.forEach(product => {
            const card = document.createElement("div");

            const name = document.createElement("h3");
            name.textContent = product.name;

            const price = document.createElement("p");
            price.textContent = `Price: ${product.price}`;

            const stock = document.createElement("p");
            stock.textContent = `Stock: ${product.stock}`;

            card.append(name, price, stock);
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