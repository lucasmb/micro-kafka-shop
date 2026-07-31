import { clerkPlugin, getAuth } from "@clerk/fastify";
import Fastify from "fastify";
import { shouldBeUser } from "./middleware/authMiddleware.js";
import { connectOrderDB } from "@repo/order-db";
import { orderRoute } from "./routes/order.js";
import { producer, consumer } from "./utils/kafka";
import { runKafkaSubscriptions } from "./utils/subscriptions.js";

const fastify = Fastify({
  logger: true,
});

fastify.register(clerkPlugin);

// Declare a route
fastify.get("/health", async function handler(request, reply) {
  return reply.status(200).send({
    status: "ok",
    uptime: process.uptime(),
    timestampt: Date.now(),
  });
});

fastify.get("/test", { preHandler: shouldBeUser }, async (request, reply) => {
  return reply.send({
    message: "Order Service Authenticated",
    userId: request.userId,
  });
  // return { hello: 'world' }
});

//Routes
fastify.register(orderRoute);

// Run the server!
const start = async () => {
  try {
    console.info("Connecting to Kafka and ordersDB...");
    await Promise.all([
      connectOrderDB(),
      producer.connect(),
      consumer.connect(),
    ]);
    console.info("Kafka connected successfully.");

    await runKafkaSubscriptions();
    await fastify.listen({ port: 8001 });
    console.info("Order service running on port 8001");
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

start();
