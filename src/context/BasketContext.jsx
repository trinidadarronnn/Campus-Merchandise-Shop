import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

// Keep basket and orders together so checkout is saved as one snapshot.
const STORAGE_KEY = "@campus-merch/basket-and-orders";

const BasketContext = createContext();

export function BasketProvider({ children }) {
  const [basketItems, setBasketItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notification, setNotification] = useState("");

  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [storageError, setStorageError] = useState("");
  const saveQueue = useRef(Promise.resolve());

  // Mount: restore saved data before allowing changes or automatic saves.
  useEffect(() => {
    if (isLoaded) return;
    let active = true;

    async function loadData() {
      setLoadError("");
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        const data = saved ? JSON.parse(saved) : { basketItems: [], orders: [] };
        if (!Array.isArray(data.basketItems) || !Array.isArray(data.orders)) {
          throw new Error("Invalid saved basket data");
        }
        if (active) {
          setBasketItems(data.basketItems);
          setOrders(data.orders);
          setIsLoaded(true);
        }
      } catch (error) {
        if (active) {
          setLoadError("Unable to load your saved basket and orders.");
        }
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  // Update: serialize saves so rapid changes finish in the correct order.
  useEffect(() => {
    if (!isLoaded) return;
    let active = true;
    const snapshot = JSON.stringify({ basketItems, orders });
    saveQueue.current = saveQueue.current
      .catch(() => {})
      .then(() => AsyncStorage.setItem(STORAGE_KEY, snapshot));

    saveQueue.current.then(
      () => { if (active) setStorageError(""); },
      () => {
        if (active) setStorageError("Changes could not be saved. Tap to retry.");
      },
    );
    return () => {
      active = false;
    };
  }, [basketItems, orders, isLoaded, loadAttempt]);

  // Add product to basket
  const addToBasket = (product) => {
    setNotification(`${product.name} added to basket!`);

    setBasketItems((currentItems) => {
      const existingItem = currentItems.find((item) => item.id === product.id);

      if (existingItem) {
        return currentItems.map((item) =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item,
        );
      }

      return [...currentItems, { ...product, qty: 1 }];
    });

    setTimeout(() => {
      setNotification("");
    }, 2000);
  };

  // Increase product quantity
  const increaseQuantity = (id) => {
    setBasketItems((currentItems) =>
      currentItems.map((item) =>
        item.id === id ? { ...item, qty: item.qty + 1 } : item,
      ),
    );
  };

  // Decrease product quantity
  const decreaseQuantity = (id) => {
    setBasketItems((currentItems) =>
      currentItems
        .map((item) => (item.id === id ? { ...item, qty: item.qty - 1 } : item))
        .filter((item) => item.qty > 0),
    );
  };

  // Remove product from basket
  const removeFromBasket = (id) => {
    setBasketItems((currentItems) =>
      currentItems.filter((item) => item.id !== id),
    );
  };

  // Checkout selected products
  const checkoutItems = (selectedIds) => {
    const itemsToCheckout = basketItems.filter((item) =>
      selectedIds.includes(item.id),
    );

    if (itemsToCheckout.length === 0) {
      return null;
    }

    const total = itemsToCheckout.reduce((sum, item) => {
      const price = Number(String(item.price).replace(/[₱,\s]/g, ""));

      return sum + (Number.isNaN(price) ? 0 : price) * item.qty;
    }, 0);

    const newOrder = {
      id: Date.now().toString(),
      items: itemsToCheckout,
      total,
      status: "Pending",
      createdAt: new Date().toISOString(),
    };

    setOrders((currentOrders) => [newOrder, ...currentOrders]);

    // Remove only checked-out products
    setBasketItems((currentItems) =>
      currentItems.filter((item) => !selectedIds.includes(item.id)),
    );

    return newOrder;
  };

  if (!isLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
        {loadError ? (
          <Pressable onPress={() => setLoadAttempt((attempt) => attempt + 1)}>
            <Text>{loadError} Tap to retry.</Text>
          </Pressable>
        ) : (
          <ActivityIndicator size="large" color="#436443" />
        )}
      </View>
    );
  }

  return (
    <BasketContext.Provider
      value={{
        basketItems,
        addToBasket,
        notification,
        increaseQuantity,
        decreaseQuantity,
        removeFromBasket,
        orders,
        checkoutItems,
      }}
    >
      {storageError ? (
        <Pressable onPress={() => setLoadAttempt((attempt) => attempt + 1)}>
          <Text style={{ padding: 12, color: "#a00000" }}>{storageError}</Text>
        </Pressable>
      ) : null}
      {children}
    </BasketContext.Provider>
  );
}

// Access basket context
export function useBasket() {
  return useContext(BasketContext);
}
