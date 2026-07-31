import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { shouldBeUser } from "./middleware/authMiddleware";
import productRouter from "./routes/product.routes";
import categoryRouter from "./routes/category.routes";
import { producer, consumer } from "./utils/kafka";
const app = express();

app.use(
  cors({
    origin: ["http://localhost:3002", "http://localhost:3003"],
    credentials: true,
  }),
);
app.use(express.json());
app.use(clerkMiddleware());

app.get("/health", (req: Request, res: Response) => {
  return res.status(200).json({
    status: "ok",
    uptime: process.uptime(),
    timestampt: Date.now(),
  });
});

app.get("/test", shouldBeUser, async (req: Request, res: Response) => {
  return res
    .status(200)
    .json({ message: "Prod service Authenticated", userId: req.userId });
});

app.use("/products", productRouter);
app.use("/categories", categoryRouter);

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error(err);
  return res
    .status(err?.status || 500)
    .json({ message: err?.message || "Internal Server Error" });
});

const start = async () => {
  try {
    console.info("Connecting to Kafka...");
    await Promise.all([producer.connect(), consumer.connect()]);
    console.info("Kafka connected successfully.");

    app.listen(8000, () => {
      console.info("Product service running on port 8000");
    });
  } catch (error) {
    console.error("Failed starting the server on port 8000", error);
    process.exit(1);
  }
};

start();
