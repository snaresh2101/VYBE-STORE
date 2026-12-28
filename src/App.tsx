import { useEffect, useMemo, useState, type FormEvent } from "react";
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

type Variant = {
  id: string;
  product_id: string;
  size: string;
  color: string;
  sku: string | null;
  supplier: string | null;
  supplier_variant_id: string | null;
  stock_quantity: number;
  is_available: boolean;
};

type CartItem = {
  variantId: string;
  quantity: number;
};

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [adminOpen, setAdminOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [message, setMessage] = useState("");

  // PRODUCT FORM

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("799");
  const [categoryId, setCategoryId] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);

  // VARIANT FORM

  const [variantProductId, setVariantProductId] = useState("");
  const [variantSize, setVariantSize] = useState("M");
  const [variantColor, setVariantColor] = useState("Black");
  const [variantSku, setVariantSku] = useState("");
  const [variantSupplier, setVariantSupplier] = useState("Qikink");
  const [supplierVariantId, setSupplierVariantId] = useState("");
  const [variantStock, setVariantStock] = useState("0");

  // CART PERSISTENCE

  useEffect(() => {
    try {
      const saved = localStorage.getItem("vybe-cart");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      localStorage.removeItem("vybe-cart");
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("vybe-cart", JSON.stringify(cart));
  }, [cart]);

  // LOAD PRODUCTS

  async function loadProducts() {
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

    const loaded = data || [];
    setProducts(loaded);

    if (loaded.length) {
      const { data: images, error: imageError } = await supabase
        .from("product_images")
        .select("product_id,image_url")
        .in("product_id", loaded.map((p) => p.id))
        .order("display_order", { ascending: true });

      if (imageError) {
        console.error(imageError.message);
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

  // LOAD VARIANTS

  async function loadVariants() {
    const { data, error } = await supabase
      .from("vybe_product_variants")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Variant loading error:", error.message);
      return;
    }

    setVariants(data || []);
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

  // AUTHENTICATION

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

  useEffect(() => {
    loadProducts();
    loadCategories();
    loadVariants();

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

  // LOGIN

  async function login(e: FormEvent) {
    e.preventDefault();
    setMessage("Signing in...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setMessage(error ? error.message : "Login successful.");
  }

  // LOGOUT

  async function logout() {
    await supabase.auth.signOut();
    setMessage("Signed out.");
  }

  // ADD PRODUCT

  async function addProduct(e: FormEvent) {
    e.preventDefault();

    if (!isAdmin) {
      setMessage("Admin access required.");
      return;
    }

    if (!selectedImage || !selectedImage.type.startsWith("image/")) {
      setMessage("Please select a valid product image.");
      return;
    }

    if (selectedImage.size > 5 * 1024 * 1024) {
      setMessage("Image must be smaller than 5 MB.");
      return;
    }

    if (!name.trim() || !slug.trim() || !categoryId || Number(price) <= 0) {
      setMessage("Complete all required fields.");
      return;
    }

    setMessage("Creating product...");

    const { data: product, error } = await supabase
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

    if (error) {
      setMessage(error.message);
      return;
    }

    const safeFileName = selectedImage.name.replace(
      /[^a-zA-Z0-9.-]/g,
      "-"
    );

    const imagePath = `${product.id}/${Date.now()}-${safeFileName}`;

    setMessage("Uploading image...");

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

    const { data: imageData } = supabase.storage
      .from("product-images")
      .getPublicUrl(imagePath);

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

    setMessage("Product created successfully!");

    setName("");
    setSlug("");
    setDescription("");
    setPrice("799");
    setCategoryId("");
    setSelectedImage(null);

    await loadProducts();
  }

  // ADD PRODUCT VARIANT

  async function addVariant(e: FormEvent) {
    e.preventDefault();

    if (!isAdmin) {
      setMessage("Admin access required.");
      return;
    }

    if (!variantProductId || !variantSize || !variantColor.trim()) {
      setMessage("Complete the variant details.");
      return;
    }

    setMessage("Adding variant...");

    const { error } = await supabase
      .from("vybe_product_variants")
      .insert({
        product_id: variantProductId,
        size: variantSize,
        color: variantColor.trim(),
        sku: variantSku.trim() || null,
        supplier: variantSupplier || null,
        supplier_variant_id: supplierVariantId.trim() || null,
        stock_quantity: Number(variantStock),
        is_available: true,
      });

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Product variant added successfully!");

    setVariantSku("");
    setSupplierVariantId("");
    setVariantStock("0");

    await loadVariants();
  }
    // DELETE VARIANT

  async function deleteVariant(id: string) {
    if (!isAdmin) return;

    if (!window.confirm("Delete this variant?")) return;

    const { error } = await supabase
      .from("vybe_product_variants")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Variant deleted.");
    await loadVariants();
  }

  // DELETE PRODUCT

  async function deleteProduct(id: string) {
    if (!isAdmin) return;

    if (!window.confirm("Delete this product and its variants?")) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Product deleted.");
    await Promise.all([loadProducts(), loadVariants()]);
  }

  // PRODUCT VARIANTS

  const availableVariants = useMemo(() => {
    if (!selectedProduct) return [];

    return variants.filter(
      (v) => v.product_id === selectedProduct.id && v.is_available
    );
  }, [selectedProduct, variants]);

  const selectedVariant = availableVariants.find(
    (v) => v.id === selectedVariantId
  );

  // CART DETAILS

  const cartDetails = useMemo(() => {
    return cart
      .map((item) => {
        const variant = variants.find((v) => v.id === item.variantId);
        const product = products.find((p) => p.id === variant?.product_id);

        if (!variant || !product) return null;

        return {
          ...item,
          variant,
          product,
          total: Number(product.price) * item.quantity,
        };
      })
      .filter((item) => item !== null);
  }, [cart, variants, products]);

  const cartTotal = cartDetails.reduce(
    (sum, item) => sum + item.total,
    0
  );

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  // OPEN PRODUCT DETAILS

  function openProduct(product: Product) {
    setSelectedProduct(product);
    setSelectedVariantId("");
  }

  // ADD TO CART

  function addToCart() {
    if (!selectedVariant) {
      alert("Please select a size and colour.");
      return;
    }

    setCart((old) => {
      const existing = old.find(
        (item) => item.variantId === selectedVariant.id
      );

      if (existing) {
        return old.map((item) =>
          item.variantId === selectedVariant.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...old,
        { variantId: selectedVariant.id, quantity: 1 },
      ];
    });

    setSelectedProduct(null);
  }

  // CHANGE CART QUANTITY

  function updateQuantity(variantId: string, amount: number) {
    setCart((old) =>
      old
        .map((item) =>
          item.variantId === variantId
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeFromCart(variantId: string) {
    setCart((old) =>
      old.filter((item) => item.variantId !== variantId)
    );
  }

  return (
    <div className="app">

      <div className="announcement">
        INTRODUCING VYBE — EVERYDAY STREETWEAR, REDEFINED.
      </div>

      <header className="navbar">
        <a href="#" className="logo">VYBE<span>.</span></a>

        <nav className="nav-links">
          <a href="#">HOME</a>
          <a href="#collection">SHOP</a>
          <a href="#about">ABOUT</a>
          <a href="#contact">CONTACT</a>
        </nav>

        <div className="header-actions">
          <button
            onClick={() => {
              setAdminOpen(!adminOpen);
              setCartOpen(false);
            }}
          >
            {adminOpen ? "STORE" : "ADMIN"}
          </button>

          <button
            onClick={() => {
              setCartOpen(true);
              setAdminOpen(false);
            }}
          >
            BAG ({cartCount})
          </button>
        </div>
      </header>

      {/* ADMIN PANEL */}

      {adminOpen ? (
        <main className="admin-page">

          <div className="admin-heading">
            <p className="eyebrow">VYBE MANAGEMENT</p>
            <h1>ADMIN PANEL<span>.</span></h1>
            <p>Manage your VYBE products and variants.</p>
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
              <p>Your account does not have the admin role.</p>
              <button onClick={logout}>SIGN OUT</button>
            </div>
          ) : (
            <div className="admin-content">

              <div className="admin-toolbar">
                <h2>Product Management</h2>
                <button onClick={logout}>SIGN OUT</button>
              </div>

              {/* ADD PRODUCT */}

              <form className="admin-form" onSubmit={addProduct}>
                <h2>Add New Product</h2>

                <label>Product name</label>
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setSlug(
                      e.target.value.toLowerCase().trim()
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

                <label>Product image</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    setSelectedImage(e.target.files?.[0] || null)
                  }
                  required
                />

                {selectedImage && <p>{selectedImage.name}</p>}

                <button type="submit">CREATE PRODUCT</button>
                <p>{message}</p>
              </form>

              {/* ADD VARIANT */}

              <form className="admin-form" onSubmit={addVariant}>
                <h2>Add Product Variant</h2>

                <label>Choose product</label>
                <select
                  value={variantProductId}
                  onChange={(e) => setVariantProductId(e.target.value)}
                  required
                >
                  <option value="">Choose product</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>

                <label>Size</label>
                <select
                  value={variantSize}
                  onChange={(e) => setVariantSize(e.target.value)}
                >
                  {["XS", "S", "M", "L", "XL", "XXL", "XXXL", "Free Size"].map(
                    (size) => (
                      <option key={size} value={size}>{size}</option>
                    )
                  )}
                </select>

                <label>Colour</label>
                <input
                  value={variantColor}
                  onChange={(e) => setVariantColor(e.target.value)}
                  placeholder="Black"
                  required
                />

                <label>SKU (optional)</label>
                <input
                  value={variantSku}
                  onChange={(e) => setVariantSku(e.target.value)}
                  placeholder="VYBE-ESS-BLK-M"
                />

                <label>Supplier</label>
                <select
                  value={variantSupplier}
                  onChange={(e) => setVariantSupplier(e.target.value)}
                >
                  <option value="Qikink">Qikink</option>
                  <option value="Gelato">Gelato</option>
                  <option value="Manual">Manual / Other</option>
                </select>

                <label>Supplier variant ID (optional)</label>
                <input
                  value={supplierVariantId}
                  onChange={(e) => setSupplierVariantId(e.target.value)}
                  placeholder="Supplier's actual variant ID"
                />

                <label>Stock quantity</label>
                <input
                  type="number"
                  min="0"
                  value={variantStock}
                  onChange={(e) => setVariantStock(e.target.value)}
                  required
                />

                <button type="submit">ADD VARIANT</button>
                <p>{message}</p>
              </form>

              {/* PRODUCTS */}

              <h2>Existing Products</h2>

              {products.map((product) => (
                <div className="admin-product" key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <p>₹{product.price}</p>
                    <p>
                      {variants.filter(
                        (v) => v.product_id === product.id
                      ).length} variants
                    </p>
                  </div>

                  <button onClick={() => deleteProduct(product.id)}>
                    DELETE
                  </button>
                </div>
              ))}

              {/* VARIANTS */}

              <h2 className="admin-section-title">Existing Variants</h2>

              {variants.length === 0 && <p>No variants added yet.</p>}

              {variants.map((variant) => {
                const product = products.find(
                  (p) => p.id === variant.product_id
                );

                return (
                  <div className="admin-product" key={variant.id}>
                    <div>
                      <strong>{product?.name || "Product"}</strong>
                      <p>
                        {variant.color} / {variant.size}
                      </p>
                      <p>SKU: {variant.sku || "Not assigned"}</p>
                      <p>Supplier: {variant.supplier || "Not assigned"}</p>
                      <p>Stock: {variant.stock_quantity}</p>
                    </div>

                    <button onClick={() => deleteVariant(variant.id)}>
                      DELETE
                    </button>
                  </div>
                );
              })}

            </div>
          )}
        </main>
      ) : (
        <>
          {/* STOREFRONT */}

          <main>
            <section className="hero" id="home">
              <div className="hero-content">
                <p className="eyebrow">THE NEW STREETWEAR CULTURE</p>

                <h1>WEAR YOUR<br />VIBE<span>.</span></h1>

                <p className="hero-description">
                  Designed for everyday expression. Discover a new
                  standard of minimal streetwear.
                </p>

                <a href="#collection" className="shop-button">
                  EXPLORE COLLECTION ↗
                </a>
              </div>

              <div className="hero-image" />
              <div className="hero-index">01 / VYBE COLLECTION</div>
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
                          <div className="product-placeholder">VYBE.</div>
                        )}

                        <button
                          className="quick-add"
                          onClick={() => openProduct(product)}
                        >
                          VIEW PRODUCT ↗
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
              <h2>YOUR STYLE.<br />YOUR RULES.</h2>
              <a href="#collection">FIND YOUR VYBE ↗</a>
            </section>

            {/* CONTACT SECTION */}

            <section
              id="contact"
              style={{
                padding: "88px 8%",
                background: "#f5f3ee",
                color: "#111111",
                textAlign: "center",
              }}
            >
              <p className="eyebrow">WE'RE HERE TO HELP</p>

              <h2
                style={{
                  margin: "12px 0",
                  fontSize: "clamp(2rem, 5vw, 3.5rem)",
                }}
              >
                CONTACT VYBE<span>.</span>
              </h2>

              <p
                style={{
                  maxWidth: "560px",
                  margin: "0 auto 22px",
                  lineHeight: 1.7,
                }}
              >
                Have a question about VYBE or need help?
                Send our support team an email.
                We'll get back to you as soon as we can.
              </p>

              <a
                href="mailto:vybe.streetwear.in@gmail.com"
                style={{
                  color: "#111111",
                  fontWeight: 700,
                  textUnderlineOffset: "5px",
                }}
              >
                vybe.streetwear.in@gmail.com
              </a>
            </section>
          </main>

          <footer>
            <a href="#" className="footer-logo">VYBE.</a>
            <p>WEAR YOUR VIBE. © 2026 VYBE.</p>
            <p>BUILT FOR EVERYDAY EXPRESSION.</p>
            <a href="#contact">CONTACT US</a>
          </footer>
        </>
      )}

      {/* PRODUCT DETAILS */}

      {selectedProduct && !adminOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="product-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedProduct(null)}
            >
              ×
            </button>

            <div className="modal-image">
              {productImages[selectedProduct.id] ? (
                <img
                  src={productImages[selectedProduct.id]}
                  alt={selectedProduct.name}
                />
              ) : (
                <div className="product-placeholder">VYBE.</div>
              )}
            </div>

            <div className="modal-details">
              <p className="eyebrow">VYBE / STREETWEAR</p>
              <h2>{selectedProduct.name}</h2>
              <h3>₹{selectedProduct.price}</h3>

              <p className="modal-description">
                {selectedProduct.description ||
                  "Premium everyday streetwear. Wear your vibe."}
              </p>

              <label>Choose size and colour</label>

              {availableVariants.length === 0 ? (
                <p className="empty-variants">
                  No available variants yet. Please check back soon.
                </p>
              ) : (
                <div className="variant-options">
                  {availableVariants.map((variant) => (
                    <button
                      key={variant.id}
                      className={
                        selectedVariantId === variant.id
                          ? "variant-option selected"
                          : "variant-option"
                      }
                      onClick={() => setSelectedVariantId(variant.id)}
                    >
                      {variant.size} / {variant.color}
                    </button>
                  ))}
                </div>
              )}

              <button
                className="modal-add-button"
                disabled={!selectedVariant}
                onClick={addToCart}
              >
                ADD TO BAG — ₹{selectedProduct.price}
              </button>

              <p className="modal-note">
                Secure checkout will be enabled after payment integration.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* CART DRAWER */}

      {cartOpen && (
        <div
          className="cart-backdrop"
          onClick={() => setCartOpen(false)}
        >
          <aside
            className="cart-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cart-heading">
              <h2>YOUR BAG ({cartCount})</h2>
              <button onClick={() => setCartOpen(false)}>×</button>
            </div>

            {cartDetails.length === 0 ? (
              <div className="empty-cart">
                <h3>Your bag is empty.</h3>
                <p>Discover your next favourite piece.</p>
                <button onClick={() => setCartOpen(false)}>
                  CONTINUE SHOPPING
                </button>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cartDetails.map((item) => (
                    <div
                      className="cart-item"
                      key={item.variantId}
                    >
                      {productImages[item.product.id] ? (
                        <img
                          src={productImages[item.product.id]}
                          alt={item.product.name}
                        />
                      ) : (
                        <div className="cart-placeholder">V.</div>
                      )}

                      <div className="cart-item-details">
                        <strong>{item.product.name}</strong>
                        <p>
                          {item.variant.color} / {item.variant.size}
                        </p>
                        <p>₹{item.product.price}</p>

                        <div className="quantity-control">
                          <button
                            onClick={() =>
                              updateQuantity(item.variantId, -1)
                            }
                          >
                            −
                          </button>

                          <span>{item.quantity}</span>

                          <button
                            onClick={() =>
                              updateQuantity(item.variantId, 1)
                            }
                          >
                            +
                          </button>
                        </div>

                        <button
                          className="remove-item"
                          onClick={() =>
                            removeFromCart(item.variantId)
                          }
                        >
                          REMOVE
                        </button>
                      </div>

                      <strong>₹{item.total}</strong>
                    </div>
                  ))}
                </div>

                <div className="cart-summary">
                  <div>
                    <span>Subtotal</span>
                    <strong>
                      ₹{cartTotal.toLocaleString("en-IN")}
                    </strong>
                  </div>

                  <p>
                    Shipping and applicable taxes will be calculated at checkout.
                  </p>

                  <button disabled>
                    CHECKOUT — COMING SOON
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

    </div>
  );
}

export default App;