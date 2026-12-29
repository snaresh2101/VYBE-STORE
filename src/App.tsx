
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";

declare global {
  interface Window {
    Razorpay: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      prefill: {
        name: string;
        email: string;
        contact: string;
      };
      theme: {
        color: string;
      };
      modal?: {
        ondismiss?: () => void;
      };
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void;
    }) => {
      open: () => void;
    };
  }
}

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

type CustomerOrder = {
  id: string;
  order_number: string;
  status: string;
  payment_status?: string | null;
  total: number | string;
  currency?: string | null;
  created_at: string;
};

type CustomerOrderItem = {
  id: string;
  order_id: string;
  product_name: string;
  size: string | null;
  color: string | null;
  quantity: number;
  unit_price: number | string;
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

  // AUTHENTICATION

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [message, setMessage] = useState("");

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPassword, setCustomerPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // CUSTOMER ORDER HISTORY

  const [orderHistoryOpen, setOrderHistoryOpen] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [orderItems, setOrderItems] = useState<CustomerOrderItem[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  // CHECKOUT

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [paymentWindowOpen, setPaymentWindowOpen] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [completedOrderNumber, setCompletedOrderNumber] = useState("");

  const [deliveryName, setDeliveryName] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryState, setDeliveryState] = useState("");
  const [deliveryPincode, setDeliveryPincode] = useState("");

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

  // LOAD VARIANTS

  async function loadVariants() {
    const { data, error } = await supabase
      .from("vybe_product_variants")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Variant loading error:", error.message);
      setVariants([]);
      return;
    }

    setVariants((data || []) as Variant[]);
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

  // AUTHENTICATION AND ADMIN ROLE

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

  // ADMIN LOGIN

  async function login(e: FormEvent) {
    e.preventDefault();
    setMessage("Signing in...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setMessage(error ? error.message : "Login successful.");
  }

  // CUSTOMER LOGIN AND SIGNUP

  async function customerAuth(e: FormEvent) {
    e.preventDefault();

    setAuthLoading(true);
    setAuthMessage(
      authMode === "signup" ? "Creating account..." : "Signing in..."
    );

    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: customerEmail.trim(),
          password: customerPassword,
          options: {
            data: {
              full_name: customerName.trim(),
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          setAuthMessage("Account created successfully!");
          setAuthOpen(false);
          setCartOpen(true);
          setCustomerPassword("");
        } else {
          setAuthMessage(
            "Account created! Please verify your email, then log in."
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: customerEmail.trim(),
          password: customerPassword,
        });

        if (error) throw error;

        setAuthMessage("Login successful!");
        setAuthOpen(false);
        setCartOpen(true);
        setCustomerPassword("");
      }
    } catch (error: any) {
      setAuthMessage(error.message || "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  // LOGOUT

  async function logout() {
    await supabase.auth.signOut();

    setMessage("Signed out.");
    setAuthMessage("");
    setCartOpen(false);
    setAuthOpen(false);
    setAdminOpen(false);
    setCheckoutOpen(false);
  }

  // CUSTOMER ACCOUNT BUTTON

  function openCustomerAccount() {
    setAuthMode("login");
    setAuthMessage("");

    if (user) {
      setAuthOpen(false);
    } else {
      setAuthOpen(true);
    }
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

    const stock = Number(variantStock);

    if (!Number.isInteger(stock) || stock < 0) {
      setMessage("Enter a valid stock quantity.");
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
        stock_quantity: stock,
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

  // LOAD CUSTOMER ORDER HISTORY

  async function openOrderHistory() {
    if (!user) {
      setAuthMode("login");
      setAuthMessage("Please log in to view your orders.");
      setAuthOpen(true);
      return;
    }

    setOrderHistoryOpen(true);
    setOrdersLoading(true);
    setOrdersError("");

    const { data: orderData, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (orderError) {
      console.error("Order history loading error:", orderError.message);
      setOrdersError("Unable to load your orders. Please try again.");
      setOrders([]);
      setOrderItems([]);
      setOrdersLoading(false);
      return;
    }

    const loadedOrders = (orderData || []) as CustomerOrder[];
    setOrders(loadedOrders);

    if (loadedOrders.length === 0) {
      setOrderItems([]);
      setOrdersLoading(false);
      return;
    }

    const orderIds = loadedOrders.map((order) => order.id);

    const { data: itemData, error: itemError } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds);

    if (itemError) {
      console.error("Order item history loading error:", itemError.message);
      setOrdersError("Your orders loaded, but some item details could not be loaded.");
      setOrderItems([]);
    } else {
      setOrderItems((itemData || []) as CustomerOrderItem[]);
    }

    setOrdersLoading(false);
  }

  // PRODUCT VARIANTS

  const productVariants = useMemo(() => {
    if (!selectedProduct) return [];

    return variants.filter(
      (variant) =>
        String(variant.product_id).trim() ===
        String(selectedProduct.id).trim()
    );
  }, [selectedProduct, variants]);

  const selectedVariant = productVariants.find(
    (variant) =>
      variant.id === selectedVariantId &&
      variant.is_available === true &&
      Number(variant.stock_quantity) > 0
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
      alert("Please select an available size and colour.");
      return;
    }

    const existingItem = cart.find(
      (item) => item.variantId === selectedVariant.id
    );

    if (
      existingItem &&
      existingItem.quantity >= Number(selectedVariant.stock_quantity)
    ) {
      alert("Maximum available stock reached.");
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
        .map((item) => {
          if (item.variantId !== variantId) return item;

          const variant = variants.find((v) => v.id === variantId);
          const newQuantity = item.quantity + amount;

          if (
            amount > 0 &&
            variant &&
            newQuantity > Number(variant.stock_quantity)
          ) {
            alert("Maximum available stock reached.");
            return item;
          }

          return { ...item, quantity: newQuantity };
        })
        .filter((item) => item.quantity > 0)
    );
  }

  function removeFromCart(variantId: string) {
    setCart((old) =>
      old.filter((item) => item.variantId !== variantId)
    );
  }

  // CHECKOUT ACCESS

  function handleCheckout() {
    if (!user) {
      setAuthMode("login");
      setAuthMessage("");
      setAuthOpen(true);
      return;
    }

    if (cartDetails.length === 0) {
      setCheckoutMessage("Your cart is empty.");
      return;
    }

    setCheckoutMessage("");
    setOrderSuccess(false);
    setCompletedOrderNumber("");

    setDeliveryName(user.user_metadata?.full_name || "");
    setDeliveryPhone("");
    setDeliveryAddress("");
    setDeliveryCity("");
    setDeliveryState("");
    setDeliveryPincode("");

    setCartOpen(false);
    setCheckoutOpen(true);
  }

  // LOAD RAZORPAY CHECKOUT SCRIPT

  async function loadRazorpayScript(): Promise<boolean> {
    if (window.Razorpay) return true;

    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";

      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);

      document.body.appendChild(script);
    });
  }

  // SUBMIT CHECKOUT AND OPEN RAZORPAY

  async function submitCheckout(e: FormEvent) {
    e.preventDefault();

    if (!user) {
      setCheckoutMessage("Please log in before checkout.");
      return;
    }

    if (cartDetails.length === 0) {
      setCheckoutMessage("Your cart is empty.");
      return;
    }

    setCheckoutLoading(true);
    setCheckoutMessage("Preparing your order...");

    try {
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded) {
        throw new Error("Unable to load Razorpay. Please try again.");
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("Your session expired. Please log in again.");
      }

      const address = {
        fullName: deliveryName.trim(),
        phone: deliveryPhone.trim(),
        addressLine: deliveryAddress.trim(),
        city: deliveryCity.trim(),
        state: deliveryState.trim(),
        pincode: deliveryPincode.trim(),
      };

      const createResponse = await fetch("/api/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          items: cart.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
          })),
          address,
        }),
      });

      const orderData = await createResponse.json();

      if (!createResponse.ok) {
        throw new Error(orderData.error || "Could not create your order.");
      }

      if (!window.Razorpay) {
        throw new Error("Razorpay checkout did not load correctly.");
      }

      setCheckoutMessage("Opening secure payment...");

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "VYBE",
        description: `Order ${orderData.orderNumber}`,
        order_id: orderData.razorpayOrderId,

        prefill: {
          name: deliveryName.trim(),
          email: user.email || "",
          contact: deliveryPhone.trim(),
        },

        theme: {
          color: "#111111",
        },

        modal: {
          ondismiss: () => {
            setPaymentWindowOpen(false);
            setCheckoutLoading(false);
            setCheckoutMessage(
              "Payment window closed. Your order is still pending."
            );
          },
        },

        handler: async (paymentResponse) => {
          setCheckoutMessage("Verifying your payment...");
          setPaymentWindowOpen(false);

          try {
            const verifyResponse = await fetch("/api/verify-payment", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                internalOrderId: orderData.internalOrderId,
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
              }),
            });

            const verifyData = await verifyResponse.json();

            if (!verifyResponse.ok || !verifyData.success) {
              throw new Error(
                verifyData.error ||
                "Payment verification needs attention. Please contact support."
              );
            }

            setCart([]);
            setOrderSuccess(true);
            setCompletedOrderNumber(orderData.orderNumber);
            setCheckoutMessage("");

            await loadVariants();
          } catch (error: any) {
            setCheckoutMessage(
              error.message ||
              "Payment verification failed. Please contact support if charged."
            );
          } finally {
            setCheckoutLoading(false);
          }
        },
      });

      setCheckoutMessage("");
      setCheckoutLoading(false);
      setPaymentWindowOpen(true);
      razorpay.open();
    } catch (error: any) {
      setCheckoutMessage(
        error.message || "Checkout failed. Please try again."
      );
      setCheckoutLoading(false);
      setPaymentWindowOpen(false);
    }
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

          {user && !adminOpen && (
            <button
              type="button"
              className="header-my-orders"
              onClick={openOrderHistory}
            >
              MY ORDERS
            </button>
          )}

          <button onClick={openCustomerAccount}>
            {user ? "MY ACCOUNT" : "LOGIN"}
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
                      <p>{variant.color} / {variant.size}</p>
                      <p>SKU: {variant.sku || "Not assigned"}</p>
                      <p>Supplier: {variant.supplier || "Not assigned"}</p>
                      <p>Stock: {variant.stock_quantity}</p>
                      <p>
                        Status: {variant.is_available ? "Available" : "Unavailable"}
                      </p>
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

            <section id="about-us" className="policy-section">
              <p className="eyebrow">OUR IDENTITY</p>
              <h2>ABOUT VYBE<span>.</span></h2>

              <p>
                VYBE is a streetwear brand built around individuality,
                confidence and everyday self-expression.
              </p>

              <p>
                We believe style is more than what you wear.
                It is how you express yourself. Our goal is to bring
                together clean design, everyday comfort and a distinct
                streetwear identity.
              </p>

              <p>Not made to fit in. Made to stand out.</p>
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

            <section id="contact" className="policy-section contact-section">
              <p className="eyebrow">WE'RE HERE TO HELP</p>
              <h2>CONTACT VYBE<span>.</span></h2>

              <p>
                Have a question about VYBE or need help with an order?
                Our support team is here to assist you.
              </p>

              <a href="mailto:vybe.streetwear.in@gmail.com">
                vybe.streetwear.in@gmail.com
              </a>

              <p>For order-related enquiries, include your order reference.</p>
            </section>

            <section id="shipping" className="policy-section">
              <p className="eyebrow">DELIVERY INFORMATION</p>
              <h2>SHIPPING & DELIVERY<span>.</span></h2>

              <h3>Order Processing</h3>
              <p>
                Orders are processed after successful payment confirmation.
                Products are prepared and fulfilled through our
                third-party fulfilment partner.
              </p>

              <h3>Delivery Timelines</h3>
              <p>
                Delivery estimates depend on the destination, fulfilment
                location and courier service. The estimated delivery
                timeframe will be communicated to customers before
                completing their purchase.
              </p>

              <p>
                Our actual processing and delivery estimates will be
                published after confirmation with our fulfilment partner.
              </p>

              <h3>Shipping Charges</h3>
              <p>
                Applicable shipping charges will be displayed transparently
                before payment.
              </p>

              <h3>Order Tracking</h3>
              <p>
                Tracking information will be shared when it becomes
                available from our fulfilment and courier partners.
              </p>

              <h3>Delivery Problems</h3>
              <p>
                For delayed, damaged or incorrectly delivered orders,
                contact vybe.streetwear.in@gmail.com with your order details.
              </p>
            </section>

            <section id="refunds" className="policy-section">
              <p className="eyebrow">ORDER SUPPORT</p>
              <h2>CANCELLATION & REFUNDS<span>.</span></h2>

              <h3>Order Cancellation</h3>
              <p>
                Cancellation requests should be submitted as soon as
                possible after placing an order. Whether cancellation
                is possible depends on whether fulfilment has started.
              </p>

              <h3>Returns and Replacements</h3>
              <p>
                If you receive a damaged, defective or incorrect item,
                contact us with your order details and clear photographs
                of the issue.
              </p>

              <h3>Refunds</h3>
              <p>
                Approved refunds will be processed through the original
                payment method, subject to payment provider processing
                timelines.
              </p>

              <h3>Important Information</h3>
              <p>
                Our final return window, eligible reasons, cancellation
                deadline, replacement conditions and refund processing
                timeline must be confirmed and published before accepting
                customer orders.
              </p>

              <p>
                For assistance, email vybe.streetwear.in@gmail.com.
              </p>
            </section>

            <section id="privacy" className="policy-section">
              <p className="eyebrow">YOUR INFORMATION MATTERS</p>
              <h2>PRIVACY POLICY<span>.</span></h2>

              <h3>Information We Collect</h3>
              <p>
                We may collect information such as your name, email
                address, delivery address, contact details and order
                information when you use our website.
              </p>

              <h3>How We Use Your Information</h3>
              <p>
                Information is used to process orders, provide customer
                support, communicate order updates, maintain our website
                and prevent fraudulent activity.
              </p>

              <h3>Payment Information</h3>
              <p>
                Payments are intended to be handled by authorised
                third-party payment providers. VYBE does not intend
                to store customers' complete card or banking credentials.
              </p>

              <h3>Third-Party Services</h3>
              <p>
                We may share necessary order information with fulfilment,
                delivery, hosting and payment partners to provide our
                services.
              </p>

              <h3>Data Security</h3>
              <p>
                We take reasonable steps to protect customer information.
                However, no online system can guarantee absolute security.
              </p>

              <h3>Privacy Requests</h3>
              <p>
                For privacy-related questions or requests, email
                vybe.streetwear.in@gmail.com.
              </p>

              <p>
                Our final data-retention, deletion, analytics, cookie
                and third-party data-sharing practices will be reflected
                in this policy.
              </p>
            </section>

            <section id="terms" className="policy-section">
              <p className="eyebrow">PLEASE READ</p>
              <h2>TERMS & CONDITIONS<span>.</span></h2>

              <h3>Website Use</h3>
              <p>
                By accessing the VYBE website, you agree to use it lawfully
                and not interfere with its operation or security.
              </p>

              <h3>Product Information</h3>
              <p>
                We aim to display accurate product descriptions, images,
                colours and prices. Actual product appearance may vary
                slightly due to screen settings and manufacturing variations.
              </p>

              <h3>Orders and Payments</h3>
              <p>
                Orders are subject to availability and successful payment
                confirmation. Orders are also subject to the applicable
                cancellation and refund policy.
              </p>

              <h3>Intellectual Property</h3>
              <p>
                VYBE branding, original designs, graphics and website
                content may not be copied, reproduced or commercially
                used without permission.
              </p>

              <h3>Changes to Terms</h3>
              <p>
                We may update these terms when our services or applicable
                requirements change. Updated terms will be published
                on this page.
              </p>

              <h3>Contact</h3>
              <p>
                Questions about these terms can be sent to
                vybe.streetwear.in@gmail.com.
              </p>

              <p>
                Applicable business identity, jurisdiction, governing
                law and dispute-resolution details must be confirmed
                before publication.
              </p>
            </section>
          </main>

          {/* FOOTER */}

          <footer>
            <a href="#" className="footer-logo">VYBE.</a>

            <p>WEAR YOUR VIBE. © 2026 VYBE.</p>
            <p>BUILT FOR EVERYDAY EXPRESSION.</p>

            <div className="footer-links">
              <a href="#about-us">ABOUT US</a>
              <a href="#contact">CONTACT US</a>
              <a href="#shipping">SHIPPING & DELIVERY</a>
              <a href="#refunds">CANCELLATION & REFUNDS</a>
              <a href="#privacy">PRIVACY POLICY</a>
              <a href="#terms">TERMS & CONDITIONS</a>
            </div>

            <p>© 2026 VYBE. ALL RIGHTS RESERVED.</p>
          </footer>
        </>
      )}

      {/* CUSTOMER AUTHENTICATION MODAL */}

      {authOpen && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!authLoading) setAuthOpen(false);
          }}
        >
          <div
            className="product-modal customer-auth-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setAuthOpen(false)}
              disabled={authLoading}
            >
              ×
            </button>

            <div className="modal-details customer-auth-details">
              <p className="eyebrow">WELCOME TO VYBE</p>

              <h2>
                {authMode === "login" ? "YOUR ACCOUNT." : "JOIN THE VYBE."}
              </h2>

              <p>
                {authMode === "login"
                  ? "Sign in to continue with your purchase."
                  : "Create your account and discover your VYBE."}
              </p>

              <form className="admin-form" onSubmit={customerAuth}>
                {authMode === "signup" && (
                  <>
                    <label>Full Name</label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      required
                    />
                  </>
                )}

                <label>Email Address</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />

                <label>Password</label>
                <input
                  type="password"
                  value={customerPassword}
                  onChange={(e) => setCustomerPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete={
                    authMode === "login" ? "current-password" : "new-password"
                  }
                  minLength={6}
                  required
                />

                <button type="submit" disabled={authLoading}>
                  {authLoading
                    ? "PLEASE WAIT..."
                    : authMode === "login"
                      ? "SIGN IN"
                      : "CREATE ACCOUNT"}
                </button>

                <p>{authMessage}</p>
              </form>

              <p>
                {authMode === "login"
                  ? "Don't have an account?"
                  : "Already have an account?"}
              </p>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => {
                  setAuthMode(authMode === "login" ? "signup" : "login");
                  setAuthMessage("");
                }}
              >
                {authMode === "login"
                  ? "CREATE AN ACCOUNT"
                  : "LOGIN INSTEAD"}
              </button>
            </div>
          </div>
        </div>
      )}

      

      {/* LOGGED-IN CUSTOMER ACCOUNT */}

      {user && !adminOpen && (
        <div className="customer-account-status">
          <span>SIGNED IN: {user.email}</span>
          <button onClick={logout}>SIGN OUT</button>
        </div>
      )}

      {/* CUSTOMER ORDER HISTORY */}

      {orderHistoryOpen && user && (
        <div
          className="modal-backdrop"
          onClick={() => setOrderHistoryOpen(false)}
        >
          <div
            className="product-modal customer-auth-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setOrderHistoryOpen(false)}
            >
              ×
            </button>

            <div className="modal-details customer-auth-details">
              <p className="eyebrow">VYBE / YOUR ACCOUNT</p>
              <h2>MY ORDERS<span>.</span></h2>
              <p>View your purchases and payment status.</p>

              {ordersLoading ? (
                <p>Loading your orders...</p>
              ) : ordersError ? (
                <div className="admin-form">
                  <p role="alert">{ordersError}</p>
                  <button type="button" onClick={openOrderHistory}>
                    TRY AGAIN
                  </button>
                </div>
              ) : orders.length === 0 ? (
                <div className="admin-form">
                  <h3>NO ORDERS YET</h3>
                  <p>Your VYBE purchases will appear here after checkout.</p>
                  <button
                    type="button"
                    onClick={() => setOrderHistoryOpen(false)}
                  >
                    CONTINUE SHOPPING
                  </button>
                </div>
              ) : (
                <div className="admin-content">
                  {orders.map((order) => {
                    const itemsForOrder = orderItems.filter(
                      (item) => item.order_id === order.id
                    );

                    return (
                      <div className="admin-form" key={order.id}>
                        <p className="eyebrow">ORDER REFERENCE</p>
                        <h3>{order.order_number}</h3>
                        <p>
                          Placed on{" "}
                          {new Date(order.created_at).toLocaleDateString(
                            "en-IN",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            }
                          )}
                        </p>

                        <p>
                          Order status: <strong>{order.status.toUpperCase()}</strong>
                        </p>
                        <p>
                          Payment status:{" "}
                          <strong>
                            {(order.payment_status || order.status).toUpperCase()}
                          </strong>
                        </p>

                        <div className="checkout-order-summary">
                          <h3>ITEMS</h3>
                          {itemsForOrder.length === 0 ? (
                            <p>Item details are not available for this order.</p>
                          ) : (
                            itemsForOrder.map((item) => (
                              <div key={item.id}>
                                <span>
                                  {item.product_name}
                                  {item.size || item.color
                                    ? ` (${[item.size, item.color]
                                        .filter(Boolean)
                                        .join(" / ")})`
                                    : ""}{" "}
                                  × {item.quantity}
                                </span>
                                <strong>
                                  ₹
                                  {(
                                    Number(item.unit_price) * item.quantity
                                  ).toLocaleString("en-IN")}
                                </strong>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="checkout-order-summary">
                          <div className="checkout-total">
                            <span>ORDER TOTAL</span>
                            <strong>
                              ₹{Number(order.total).toLocaleString("en-IN")}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!ordersLoading && orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOrderHistoryOpen(false)}
                >
                  CLOSE
                </button>
              )}
            </div>
          </div>
        </div>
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

              {productVariants.length === 0 ? (
                <p className="empty-variants">
                  No variants found for this product yet.
                  Please check back soon.
                </p>
              ) : (
                <div className="variant-options">
                  {productVariants.map((variant) => {
                    const inStock =
                      variant.is_available === true &&
                      Number(variant.stock_quantity) > 0;

                    return (
                      <button
                        type="button"
                        key={variant.id}
                        disabled={!inStock}
                        className={[
                          "variant-option",
                          selectedVariantId === variant.id ? "selected" : "",
                          !inStock ? "sold-out" : "",
                        ].filter(Boolean).join(" ")}
                        onClick={() => setSelectedVariantId(variant.id)}
                      >
                        {variant.size} / {variant.color}
                        {!inStock ? " — SOLD OUT" : ""}
                      </button>
                    );
                  })}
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
                Sign in is required before completing your purchase.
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
                    <div className="cart-item" key={item.variantId}>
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
                        <p>{item.variant.color} / {item.variant.size}</p>
                        <p>₹{item.product.price}</p>

                        <div className="quantity-control">
                          <button
                            onClick={() => updateQuantity(item.variantId, -1)}
                          >
                            −
                          </button>

                          <span>{item.quantity}</span>

                          <button
                            onClick={() => updateQuantity(item.variantId, 1)}
                          >
                            +
                          </button>
                        </div>

                        <button
                          className="remove-item"
                          onClick={() => removeFromCart(item.variantId)}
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
                    <strong>₹{cartTotal.toLocaleString("en-IN")}</strong>
                  </div>

                  <p>Shipping: FREE</p>

                  <button onClick={handleCheckout}>
                    {user ? "CONTINUE TO CHECKOUT" : "LOGIN TO CHECKOUT"}
                  </button>

                  {user && <p>Signed in as {user.email}</p>}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {/* CHECKOUT MODAL */}

      {checkoutOpen && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!checkoutLoading && !paymentWindowOpen) {
              setCheckoutOpen(false);
            }
          }}
        >
          <div
            className="product-modal customer-auth-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              disabled={checkoutLoading || paymentWindowOpen}
              onClick={() => setCheckoutOpen(false)}
            >
              ×
            </button>

            <div className="modal-details customer-auth-details">

              {orderSuccess ? (
                <>
                  <p className="eyebrow">VYBE / ORDER CONFIRMED</p>

                  <h2>THANK YOU<span>.</span></h2>

                  <p>
                    Your payment was successfully verified.
                    Your VYBE order has been confirmed.
                  </p>

                  <div className="admin-form">
                    <h3>ORDER DETAILS</h3>
                    <p>Order number</p>
                    <strong>{completedOrderNumber}</strong>
                    <p>Payment status: PAID</p>
                    <p>We will use your delivery details to fulfil your order.</p>

                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutOpen(false);
                        setOrderSuccess(false);
                        setCartOpen(false);
                      }}
                    >
                      CONTINUE SHOPPING
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="eyebrow">VYBE / SECURE CHECKOUT</p>

                  <h2>DELIVERY DETAILS<span>.</span></h2>

                  <p>
                    Enter your delivery information before proceeding
                    to secure payment.
                  </p>

                  <form className="admin-form" onSubmit={submitCheckout}>
                    <label>Full Name</label>
                    <input
                      type="text"
                      value={deliveryName}
                      onChange={(e) => setDeliveryName(e.target.value)}
                      placeholder="Your full name"
                      autoComplete="name"
                      required
                      disabled={checkoutLoading}
                    />

                    <label>Mobile Number</label>
                    <input
                      type="tel"
                      value={deliveryPhone}
                      onChange={(e) =>
                        setDeliveryPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                      }
                      placeholder="10-digit mobile number"
                      pattern="[6-9][0-9]{9}"
                      title="Enter a valid 10-digit Indian mobile number"
                      autoComplete="tel"
                      required
                      disabled={checkoutLoading}
                    />

                    <label>Full Delivery Address</label>
                    <textarea
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="House number, street, area, landmark"
                      autoComplete="street-address"
                      required
                      disabled={checkoutLoading}
                    />

                    <label>City</label>
                    <input
                      type="text"
                      value={deliveryCity}
                      onChange={(e) => setDeliveryCity(e.target.value)}
                      placeholder="City"
                      autoComplete="address-level2"
                      required
                      disabled={checkoutLoading}
                    />

                    <label>State</label>
                    <input
                      type="text"
                      value={deliveryState}
                      onChange={(e) => setDeliveryState(e.target.value)}
                      placeholder="State"
                      autoComplete="address-level1"
                      required
                      disabled={checkoutLoading}
                    />

                    <label>PIN Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={deliveryPincode}
                      onChange={(e) =>
                        setDeliveryPincode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="6-digit PIN code"
                      pattern="[0-9]{6}"
                      title="Enter a valid 6-digit PIN code"
                      autoComplete="postal-code"
                      required
                      disabled={checkoutLoading}
                    />

                    <div className="checkout-order-summary">
                      <h3>ORDER SUMMARY</h3>

                      {cartDetails.map((item) => (
                        <div key={item.variantId}>
                          <span>
                            {item.product.name} ({item.variant.size} / {item.variant.color}) × {item.quantity}
                          </span>
                          <strong>
                            ₹{item.total.toLocaleString("en-IN")}
                          </strong>
                        </div>
                      ))}

                      <div>
                        <span>Subtotal</span>
                        <strong>₹{cartTotal.toLocaleString("en-IN")}</strong>
                      </div>

                      <div>
                        <span>Shipping</span>
                        <strong>FREE</strong>
                      </div>

                      <div className="checkout-total">
                        <span>Total</span>
                        <strong>₹{cartTotal.toLocaleString("en-IN")}</strong>
                      </div>
                    </div>

                    {checkoutMessage && (
                      <p role="status">{checkoutMessage}</p>
                    )}

                    <button
                      type="submit"
                      disabled={checkoutLoading || paymentWindowOpen || cartDetails.length === 0}
                    >
                      {checkoutLoading
                        ? "PROCESSING..."
                        : `PAY SECURELY — ₹${cartTotal.toLocaleString("en-IN")}`}
                    </button>

                    <p>
                      Secure payment powered by Razorpay.
                      Your payment details are handled by the payment provider.
                    </p>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
