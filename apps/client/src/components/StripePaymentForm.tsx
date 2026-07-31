"use client";
import { useEffect, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { CheckoutElementsProvider } from "@stripe/react-stripe-js/checkout";
import { useAuth } from "@clerk/nextjs";
import { CartItemsType, ShippingFormInputs } from "@repo/types";
import CheckoutForm from "./CheckoutForm";
import useCartStore from "@/stores/cartStore";

// const stripe = loadStripe(
//   "pk_test_51Tw3xBL1nMIrVGtYhyu3cFXa25DEovVMjaXLdoIqhbcDeqEua3MyHw7KF5oNNTnxzaMM2nMwGKweg7UmbwjLD9P2004WBJMyeY",
// );
const stripePromise = loadStripe(
  "pk_test_51Tw3xBL1nMIrVGtYhyu3cFXa25DEovVMjaXLdoIqhbcDeqEua3MyHw7KF5oNNTnxzaMM2nMwGKweg7UmbwjLD9P2004WBJMyeY",
);

const checkoutUrl: string = `${process.env.NEXT_PUBLIC_PAYMENT_SERVICE_URL}/sessions/create-checkout-session`;

const fetchClientSecret = async (cart: CartItemsType, token: string) => {
  const response = await fetch(checkoutUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ cart }),
  });

  if (!response.ok) {
    throw new Error(`Error en el servidor: ${response.statusText}`);
  }

  const json = await response.json();
  console.log("JSION: ", json);
  return json.client_secret;
};

const StripePaymentForm = ({
  shippingForm,
}: {
  shippingForm: ShippingFormInputs;
}) => {
  const { cart } = useCartStore();
  const { getToken } = useAuth();

  const [token, setToken] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  // 1. Obtener el token de Clerk de forma segura al montar el componente
  useEffect(() => {
    let isMounted = true;

    getToken()
      .then((clerkToken) => {
        if (isMounted) setToken(clerkToken);
      })
      .catch((err) => {
        console.error("Error al obtener el token:", err);
        if (isMounted) {
          setError("No se pudo autenticar la sesión.");
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [getToken]); // Se ejecuta una sola vez gracias a la dependencia estructurada

  // 2. Obtener el clientSecret una vez que el token y el carrito estén listos
  useEffect(() => {
    if (!token || !cart || cart.length === 0) return;

    let isMounted = true;
    setLoading(true);

    fetchClientSecret(cart, token)
      .then((secret) => {
        if (isMounted) {
          setClientSecret(secret);
          setError(null);
        }
      })
      .catch((err) => {
        console.error("Error al cargar la pasarela:", err);
        if (isMounted) setError("Hubo un error al inicializar el pago.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [token, cart]);

  // Manejo de estados visuales antes del renderizado del formulario
  if (loading) {
    return <div className="text-center p-4">Cargando pasarela de pago...</div>;
  }

  if (error || !clientSecret) {
    return (
      <div className="text-red-500 text-center p-4">
        {error || "Error al cargar el checkout."}
      </div>
    );
  }

  // Opciones limpias pasando el string directo requerido por Stripe
  const options = {
    clientSecret,
  };

  return (
    <CheckoutElementsProvider stripe={stripePromise} options={options}>
      <CheckoutForm shippingForm={shippingForm} />
    </CheckoutElementsProvider>
  );
};

export default StripePaymentForm;
