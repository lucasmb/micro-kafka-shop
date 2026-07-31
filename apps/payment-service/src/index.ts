import { serve } from "@hono/node-server";
import { clerkMiddleware } from "@clerk/hono";
import { Hono } from "hono";
import { cors } from "hono/cors";
import sessionRoute from "./routes/session.route.js";
import webhooksRoute from "./routes/webhooks.route.js";
import { stripe } from "./utils/stripe.js";
import { consumer, producer } from "./utils/kafka.js";
import { shouldBeUser } from "./middleware/authMiddleware.js";
import { runKafkaSubscriptions } from "./utils/subscriptions.js";
const app = new Hono();

app.use("*", clerkMiddleware());
app.use("*", cors({ origin: ["http://localhost:3002"] }));

app.route("/sessions", sessionRoute);
app.route("/webhooks", webhooksRoute);

app.post("/create-stripe-product", async (c) => {
  const res = await stripe.products.create({
    id: "1",
    name: "Test Nike T-Shirt",
    default_price_data: {
      currency: "usd",
      unit_amount: 10 * 150,
    },
  });

  return c.json(res);
});

// app.post("/stripe-product-price", shouldBeUser, async (c) => {
//   const productId = 123;
//   const res = await stripe.prices.list({
//     product: productId.toString(),
//   });

//   return c.json(res);
// });

app.get("/test", shouldBeUser, (c) => {
  return c.json({
    message: `You are logged in!`,
    userId: c.get("userId"),
  });
});

app.get("/health", (c) => {
  return c.json({
    status: "ok",
    uptime: process.uptime(),
    timestampt: Date.now(),
  });
});

const start = async () => {
  try {
    console.info("Connecting to Kafka and ordersDB...");
    await Promise.all([producer.connect(), consumer.connect()]);
    console.info("Kafka connected successfully.");

    await runKafkaSubscriptions();
    serve(
      {
        fetch: app.fetch,
        port: 8002,
      },
      (info) => {
        console.log(`Server is running on http://localhost:8002`);
      },
    );
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};
start();
