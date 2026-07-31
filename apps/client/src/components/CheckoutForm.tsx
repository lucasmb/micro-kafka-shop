import {
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout";
import { ConfirmError } from "@stripe/stripe-js";
import { ShippingFormInputs } from "@repo/types";
import { useState, useEffect, FormEvent } from "react";

const CheckoutForm = ({
  shippingForm,
}: {
  shippingForm: ShippingFormInputs;
}) => {
  const checkoutState = useCheckoutElements();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ConfirmError | null>(null);

  useEffect(() => {
    if (checkoutState.type !== "success" || !shippingForm) return;

    const syncCustomerData = async () => {
      try {
        await checkoutState.checkout.updateEmail(shippingForm.email);
        await checkoutState.checkout.updateShippingAddress({
          name: shippingForm.name || "Nombre del Cliente",
          address: {
            line1: shippingForm.address,
            city: shippingForm.city,
            country: "US", // Asegúrate de que coincida con el país de tus pruebas
          },
        });
      } catch (err) {
        console.error("Error sincronizando datos con Stripe:", err);
      }
    };

    syncCustomerData();
  }, [checkoutState.type, shippingForm, checkoutState.checkout]);

  if (checkoutState.type === "loading") {
    return <div>Loading...</div>;
  }

  if (checkoutState.type === "error") {
    return <div>Error: {checkoutState.error.message}</div>;
  }

  const { checkout } = checkoutState;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); // 👈 EVITA QUE LA PÁGINA SE RECARGUE AL HACER CLICK
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      // 4. Confirmamos el pago. Si es exitoso, Stripe redirigirá automáticamente al return_url
      const res = await checkout.confirm();

      if (res.type === "error") {
        setError(res.error);
      }
    } catch (err: any) {
      console.error("Error durante la confirmación:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    // Cambiamos a onSubmit en el formulario para capturar eventos de Enter y clicks de botón de manera nativa
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-gray-50 p-4 rounded-md hidden">
        {/* Opcional: Remover en producción, solo para depuración */}
        <pre>{JSON.stringify(checkout.lineItems, null, 2)}</pre>
      </div>

      <div className="text-xl font-bold mb-4">
        Total: ${(Number(checkout.total.total.amount) / 100).toFixed(2)}{" "}
      </div>
      <PaymentElement options={{ layout: "accordion" }} />
      <div>
        <button
          type="submit" // 👈 Especificamos explícitamente el tipo submit
          className="w-full bg-blue-600 text-white py-2 px-4 rounded-md disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? "Procesando pago..." : "Pagar ahora"}
        </button>
        {error && (
          <div className="mt-4 p-3 bg-red-100 text-red-700 rounded-md text-sm">
            {error.message}
          </div>
        )}
      </div>
    </form>
  );
};

export default CheckoutForm;
