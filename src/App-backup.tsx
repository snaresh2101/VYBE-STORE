
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";

type Product = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  is_active: boolean;
};

type Category = {
  id: string;
  name: string;
};

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [adminOpen, setAdminOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [message, setMessage] = useState("");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("799");
  const [categoryId, setCategoryId] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);

  // LOAD PRODUCTS AND THEIR IMAGES

  async function loadProducts() {
    setLoading(true);

    const { data, error } = await supabase
      .from("products")
      .select("id,name,slug,description,price,is_active")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Product loading error:", error.message);
      setLoading(false);
      return;
    }

    const loadedProducts = data || [];
    setProducts(loadedProducts);

    if (loadedProducts.length > 0) {
      const { data: images, error: imageError } = await supabase
        .from("product_images")
        .select("product_id,image_url")
        .in("product_id", loadedProducts.map((p) => p.id))
        .order("display_order", { ascending: true });

      if (imageError) {
        console.error("Image loading error:", imageError.message);
      } else {
        const imageMap: Record<string, string> = {};

        (images || []).forEach((image) => {
          if (!imageMap[image.product_id]) {
            imageMap[image.product_id] = image.image_url;
          }
        });

        setProductImages(imageMap);
      }
    } else {
      setProductImages({});
    }

    setLoading(false);
  }

  // LOAD CATEGORIES

  async function loadCategories() {
    const { data, error } = await supabase
      .from("categories")
      .select("id,name")
      .order("name");

    if (error) {
      console.error("Category loading error:", error.message);
      return;
    }

    setCategories(data || []);
  }

  // CHECK ADMIN PERMISSION

  async function checkUser(sessionUser: any) {
    setUser(sessionUser);

    if (!sessionUser) {
      setIsAdmin(false);
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", sessionUser.id)
      .single();

    if (error) {
      console.error("Profile check:", error.message);
      setIsAdmin(false);
      return;
    }

    setIsAdmin(data?.role === "admin");
  }

  // INITIALIZE APP

  useEffect(() => {
    loadProducts();
    loadCategories();

    supabase.auth.getSession().then(({ data }) => {
      checkUser(data.session?.user || null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        checkUser(session?.user || null);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  // ADMIN LOGIN

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setMessage("Signing in...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Login successful.");
    }
  }

  // ADMIN LOGOUT

  async function logout() {
    await supabase.auth.signOut();
    setMessage("Signed out.");
  }

  // ADD PRODUCT WITH IMAGE UPLOAD

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();

    if (!isAdmin) {
      setMessage("Admin access required.");
      return;
    }

    if (!selectedImage) {
      setMessage("Please select a product image.");
      return;
    }

    if (!selectedImage.type.startsWith("image/")) {
      setMessage("Please select a valid image.");
      return;
    }

    if (selectedImage.size > 5 * 1024 * 1024) {
      setMessage("Image must be smaller than 5 MB.");
      return;
    }

    if (!name.trim() || !slug.trim() || !categoryId || Number(price) <= 0) {
      setMessage("Please complete all required product details.");
      return;
    }

    setMessage("Creating product...");

    // CREATE PRODUCT IN DATABASE

    const { data: product, error: productError } = await supabase
      .from("products")
      .insert({
        name: name.trim(),
        slug: slug.trim(),
        description,
        price: Number(price),
        category_id: categoryId,
        is_active: true,
      })
      .select("id")
      .single();

    if (productError) {
      setMessage(productError.message);
      return;
    }

    // UPLOAD IMAGE TO SUPABASE STORAGE

    const safeFileName = selectedImage.name.replace(
      /[^a-zA-Z0-9.-]/g,
      "-"
    );

    const imagePath = `${product.id}/${Date.now()}-${safeFileName}`;

    setMessage("Uploading product image...");

    const { error: uploadError } = await supabase.storage
      .from("product-images")
      .upload(imagePath, selectedImage, {
        contentType: selectedImage.type,
        upsert: false,
      });

    if (uploadError) {
      setMessage(
        "Product created, but image upload failed: " + uploadError.message
      );
      return;
    }

    // GET PUBLIC IMAGE URL

    const { data: imageData } = supabase.storage
      .from("product-images")
      .getPublicUrl(imagePath);

    // SAVE IMAGE URL IN DATABASE

    const { error: imageError } = await supabase
      .from("product_images")
      .insert({
        product_id: product.id,
        image_url: imageData.publicUrl,
        alt_text: name.trim(),
        display_order: 0,
      });

    if (imageError) {
      setMessage(
        "Image uploaded, but database save failed: " + imageError.message
      );
      return;
    }

    // RESET FORM AND RELOAD PRODUCTS

    setMessage("Product and image uploaded successfully!");

    setName("");
    setSlug("");
    setDescription("");
    setPrice("799");
    setCategoryId("");
    setSelectedImage(null);

    await loadProducts();
  }

  // DELETE PRODUCT

  async function deleteProduct(id: string) {
    if (!isAdmin) return;

    if (!window.confirm("Are you sure you want to delete this product?")) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Product deleted successfully.");
      await loadProducts();
    }
  }

  return (
    <div className="app">

      <div className="announcement">
        INTRODUCING VYBE — EVERYDAY STREETWEAR, REDEFINED.
      </div>

      <header className="navbar">

        <a href="#" className="logo">
          VYBE<span>.</span>
        </a>

        <nav className="nav-links">
          <a href="#">HOME</a>
          <a href="#collection">SHOP</a>
          <a href="#about">ABOUT</a>
        </nav>

        <div className="header-actions">
          <button onClick={() => setAdminOpen(!adminOpen)}>
            {adminOpen ? "STORE" : "ADMIN"}
          </button>

          <button onClick={() => alert(`Your bag has ${cart.length} items.`)}>
            BAG ({cart.length})
          </button>
        </div>

      </header>

      {/* ADMIN DASHBOARD */}

      {adminOpen ? (

        <main className="admin-page">

          <div className="admin-heading">
            <p className="eyebrow">VYBE MANAGEMENT</p>
            <h1>ADMIN PANEL<span>.</span></h1>
            <p>Manage your VYBE product catalogue.</p>
          </div>

          {!user ? (

            <form className="admin-form" onSubmit={login}>

              <h2>Admin Login</h2>

              <label>Email</label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <label>Password</label>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button type="submit">SIGN IN</button>

              <p>{message}</p>

            </form>

          ) : !isAdmin ? (

            <div className="admin-form">

              <h2>Admin access not enabled</h2>

              <p>
                Your account is signed in, but it does not have the admin role.
              </p>

              <button onClick={logout}>SIGN OUT</button>

            </div>

          ) : (

            <div className="admin-content">

              <div className="admin-toolbar">

                <h2>Products</h2>

                <button onClick={logout}>SIGN OUT</button>

              </div>

              {/* ADD PRODUCT FORM */}

              <form className="admin-form" onSubmit={addProduct}>

                <h2>Add New Product</h2>

                <label>Product name</label>

                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);

                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .trim()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, "")
                    );
                  }}
                  required
                />

                <label>Product slug</label>

                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  required
                />

                <label>Description</label>

                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                <label>Price (INR)</label>

                <input
                  type="number"
                  min="1"
                  step="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />

                <label>Category</label>

                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                >
                  <option value="">Choose category</option>

                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}

                </select>

                <label>Product Image</label>

                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    setSelectedImage(e.target.files?.[0] || null)
                  }
                  required
                />

                {selectedImage && (
                  <p>Selected: {selectedImage.name}</p>
                )}

                <button type="submit">
                  ADD PRODUCT
                </button>

                <p>{message}</p>

              </form>

              {/* EXISTING PRODUCTS */}

              <h2>Existing Products</h2>

              {products.length === 0 && (
                <p>No products found.</p>
              )}

              {products.map((product) => (

                <div className="admin-product" key={product.id}>

                  <div>
                    <strong>{product.name}</strong>
                    <p>₹{product.price}</p>
                  </div>

                  <button onClick={() => deleteProduct(product.id)}>
                    DELETE
                  </button>

                </div>

              ))}

            </div>

          )}

        </main>

      ) : (

        /* PUBLIC STOREFRONT */

        <>

          <main>

            <section className="hero" id="home">

              <div className="hero-content">

                <p className="eyebrow">
                  THE NEW STREETWEAR CULTURE
                </p>

                <h1>
                  WEAR YOUR<br />VIBE<span>.</span>
                </h1>

                <p className="hero-description">
                  Designed for everyday expression. Discover a new
                  standard of minimal streetwear.
                </p>

                <a href="#collection" className="shop-button">
                  EXPLORE COLLECTION ↗
                </a>

              </div>

              <div className="hero-image" />

              <div className="hero-index">
                01 / VYBE COLLECTION
              </div>

            </section>

            <section className="intro" id="about">

              <p>LESS NOISE. MORE IDENTITY.</p>

              <h2>
                Not made to fit in.<br />
                <span>Made to stand out.</span>
              </h2>

            </section>

            <section className="collection" id="collection">

              <div className="section-heading">

                <div>
                  <p className="eyebrow">CURATED FOR YOU</p>
                  <h2>THE COLLECTION<span>.</span></h2>
                </div>

                <p>VYBE / ESSENTIALS</p>

              </div>

              {loading ? (

                <p>Loading products...</p>

              ) : products.length === 0 ? (

                <p>Our collection is coming soon.</p>

              ) : (

                <div className="product-grid">

                  {products.map((product) => (

                    <article className="product-card" key={product.id}>

                      <div className="product-image">

                        {productImages[product.id] ? (

                          <img
                            src={productImages[product.id]}
                            alt={product.name}
                          />

                        ) : (

                          <div className="product-placeholder">
                            VYBE.
                          </div>

                        )}

                        <button
                          className="quick-add"
                          onClick={() =>
                            setCart((old) => [...old, product.id])
                          }
                        >
                          ADD TO BAG +
                        </button>

                      </div>

                      <div className="product-info">

                        <div>
                          <h3>{product.name}</h3>
                          <p>VYBE / STREETWEAR</p>
                        </div>

                        <strong>₹{product.price}</strong>

                      </div>

                    </article>

                  ))}

                </div>

              )}

            </section>

            <section className="statement">

              <p>VYBE — EST. 2026</p>

              <h2>
                YOUR STYLE.<br />
                YOUR RULES.
              </h2>

              <a href="#collection">
                FIND YOUR VYBE ↗
              </a>

            </section>

          </main>

          <footer>

            <a href="#" className="footer-logo">
              VYBE.
            </a>

            <p>WEAR YOUR VIBE. © 2026 VYBE.</p>

            <p>BUILT FOR EVERYDAY EXPRESSION.</p>

          </footer>

        </>

      )}

    </div>
  );
}

export default App;
