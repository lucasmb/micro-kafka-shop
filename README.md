# Micro Kafka Shop

An event-driven, microservices-based e-commerce platform built on **Apache Kafka**. The project is a pnpm + Turborepo monorepo with two Next.js storefronts and three independent backend services that communicate asynchronously through Kafka topics.

## Highlights

- **Event-driven architecture** — services are decoupled and communicate via Kafka topics instead of direct HTTP calls.
- **Microservices** — Product, Order and Payment are separate services, each with its own database and framework.
- **Role-based access control** — `user` and `admin` roles enforced on every service through Clerk session claims.
- **Real payment integration** — Stripe Checkout (embedded Elements), webhooks and product synchronization.
- **Shared packages** — Kafka wrapper, Prisma/Mongoose DB clients, shared types and a UI library live in `packages/`.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                              FRONTEND                                │
│                                                                      │
│   apps/client (Next.js :3002)           apps/admin (Next.js :3003)   │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │ HTTP + Clerk JWT                 │ HTTP + Clerk JWT
                ▼                                  ▼
┌───────────────────────────┐     ┌─────────────────────────────┐
│  product-service          │     │  payment-service            │
│  Express  :8000           │     │  Hono      :8002            │
│  PostgreSQL (Prisma)      │     │  Stripe    :8002            │
└──────┬───────────────┬────┘     └───────┬───────────────┬─────┘
       │               │                  │               │
       │ produce       │ produce          │ produce       │ webhook
       ▼               ▼                  ▼               │
   ┌──────────────────────────────────────────────────┐   │
   │                    KAFKA (kafkajs)                │◄──┘
   │  topics: product.created, product.deleted,       │
   │          payment.successful                      │
   └──────┬──────────────────┬──────────────────┬─────┘
          │ consume          │ consume          │ consume
          ▼                  ▼                  ▼
┌───────────────────┐  ┌───────────────────┐
│  payment-service  │  │  order-service    │
│  creates Stripe   │  │  Fastify   :8001  │
│  products         │  │  MongoDB (Mongoose)│
└───────────────────┘  └───────────────────┘
```

### Event flow

| Topic                 | Producer               | Consumer(s)                              | Purpose                                        |
| --------------------- | ---------------------- | ---------------------------------------- | ---------------------------------------------- |
| `product.created`     | `product-service`      | `payment-service`                        | Creates a matching product/price in Stripe      |
| `product.deleted`     | `product-service`      | `payment-service`                        | Deletes the Stripe product                      |
| `payment.successful`  | `payment-service`      | `order-service`                          | Persists the order in MongoDB after checkout    |

Consumer groups: `product-group`, `payment-group`, `order-group`.

## Repository structure

```
apps/
├── admin/                  # Admin dashboard (Next.js, port 3003)
├── client/                 # Customer storefront (Next.js, port 3002)
├── order-service/          # Order management API (Fastify, port 8001)
├── payment-service/        # Stripe payments API (Hono, port 8002)
└── product-service/        # Catalog & categories API (Express, port 8000)
packages/
├── eslint-config/          # Shared ESLint 9 configs
├── kafka/                  # KafkaJS client/producer/consumer wrapper
├── order-db/               # MongoDB client + Order model (Mongoose)
├── product-db/             # PostgreSQL client + Prisma schema
├── types/                  # Shared TS types and Zod schemas
├── typescript-config/      # Shared tsconfig presets
└── ui/                     # Shared React component library
```

## Apps

### `apps/client` — Customer storefront

The public shop where customers browse, add to cart and pay.

- **Stack:** Next.js 15 (Turbopack), React 19, TypeScript, Tailwind CSS v4, Clerk Auth, Stripe (Elements + Checkout), Zustand, React Hook Form + Zod, react-toastify, lucide-react
- **Port:** `3002`
- **Features:**
  - Homepage with featured product hero and product grid
  - Product catalog with category filtering, search and price/date sorting
  - Product detail page with size/color selection (per-color images)
  - Persistent shopping cart (Zustand + localStorage hydration)
  - 3-step checkout flow: cart → shipping address → payment
  - Stripe embedded Checkout via `CheckoutElementsProvider` (client secret fetched from `payment-service`)
  - Order history, sign-in/sign-up via Clerk (Clerk-hosted pages)
  - Payment status page (`/return`) after Stripe redirect

### `apps/admin` — Admin dashboard

Management console for administrators.

- **Stack:** Next.js 15 (Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix UI primitives), TanStack Table, Recharts, React Hook Form + Zod, class-variance-authority, lucide-react, next-themes, date-fns
- **Port:** `3003`
- **Features:**
  - Dashboard with area/bar/line/pie charts, KPI cards, transaction & popular-products lists, todo list
  - Data tables (pagination, filtering, sorting) for products, payments and users
  - Product management UI (add/edit forms with sizes, colors and per-color image inputs, category/size/color pickers)
  - User detail pages, order management dialogs
  - Dark/light theme support

### `apps/product-service` — Catalog service

- **Stack:** Express 5, `@clerk/express`, `cors`, `@repo/kafka`, `@repo/product-db` (Prisma + PostgreSQL), `@repo/types`
- **Port:** `8000`
- **Endpoints:**
  - `GET /products` — list with optional `sort`, `category`, `search`, `limit` query params
  - `GET /products/:id` — single product
  - `POST /products` *(admin)* — create product; emits `product.created`
  - `PUT /products/:id` *(admin)* — update product
  - `DELETE /products/:id` *(admin)* — delete product; emits `product.deleted`
  - `GET/POST/PUT/DELETE /categories...` — category CRUD
  - `GET /health`, `GET /test` (auth check)

### `apps/order-service` — Order service

- **Stack:** Fastify 5, `@clerk/fastify`, `@repo/kafka`, `@repo/order-db` (Mongoose + MongoDB)
- **Port:** `8001`
- **Endpoints:**
  - `GET /user-orders` *(user)* — orders for the authenticated user
  - `GET /orders` *(admin)* — recent orders, supports `?limit=`
  - `GET /health`, `GET /test` (auth check)
- **Events:** consumes `payment.successful` and persists the order.

### `apps/payment-service` — Payments service

- **Stack:** Hono, `@hono/node-server`, `@clerk/hono`, `stripe`, `@repo/kafka`
- **Port:** `8002`
- **Endpoints:**
  - `POST /sessions/create-checkout-session` *(user)* — builds Stripe line items from the cart and returns a `client_secret`
  - `GET /sessions/:session_id` — retrieve checkout session status
  - `POST /webhooks/stripe` — verifies the Stripe signature and emits `payment.successful` on `checkout.session.completed`
  - `GET /health`, `GET /test` (auth check)
- **Events:** consumes `product.created` / `product.deleted` to keep Stripe products in sync.

## Packages

| Package                | Stack                                          | Purpose                                              |
| ---------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| `@repo/kafka`          | KafkaJS                                         | Factory for a Kafka client, producer and consumer with env-tunable timeouts and safe heartbeat/session defaults |
| `@repo/product-db`     | Prisma 7, `@prisma/adapter-pg`, `pg`, dotenv    | PostgreSQL client + `Product`/`Category` models, `prisma generate/migrate/deploy` scripts |
| `@repo/order-db`       | Mongoose 9                                      | MongoDB connection + `Order` model                   |
| `@repo/types`          | Zod 4 + TS types                                | Shared cart/order/product/auth types and checkout form schemas |
| `@repo/ui`             | React 19                                        | Small shared component library (button, card, code)  |
| `@repo/eslint-config`  | ESLint 9, typescript-eslint, eslint-plugin-next | Shared lint configs (`base`, `next-js`, `react-internal`) |
| `@repo/typescript-config` | —                                           | Shared tsconfig presets (`base`, `nextjs`, `react-library`) |

## Data model

### PostgreSQL — `@repo/product-db` (`Product`, `Category`)

```prisma
model Product {
  id               Int      @id @default(autoincrement())
  name             String
  shortDescription String
  description      String
  price            Int
  sizes            String[]
  colors           String[]
  images           Json
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
  categorySlug     String
  category         Category @relation(fields: [categorySlug], references: [slug])
}

model Category {
  id       Int       @id @default(autoincrement())
  name     String
  slug     String    @unique
  products Product[]
}
```

### MongoDB — `@repo/order-db` (`Order`)

```ts
{
  userId:  string,           // required
  email:   string,           // required
  amount:  number,           // required
  status:  "success" | "failed",
  products: [{ name, quantity, price }],
  timestamps: true,          // createdAt / updatedAt
}
```

## Getting started

### Prerequisites

- Node.js >= 18
- pnpm 9
- A Kafka cluster (the Kafka client defaults to brokers `localhost:9094`, `9095`, `9096`)
- PostgreSQL database
- MongoDB database
- Clerk application (publishable + secret keys)
- Stripe account (publishable/secret keys + webhook secret)

### Install

```sh
pnpm install
```

### Environment variables

Each service reads its own `.env` (dev scripts use `--env-file=.env`). Required variables:

| Variable                      | Used by              |
| ----------------------------- | -------------------- |
| `DATABASE_URL`                | `product-service`    |
| `MONGO_URL`                   | `order-service`      |
| `CLERK_SECRET_KEY`            | all services         |
| `STRIPE_SECRET_KEY`           | `payment-service`    |
| `STRIPE_WEBHOOK_SECRET`       | `payment-service`    |
| `NEXT_PUBLIC_PAYMENT_SERVICE_URL` | `client`/`admin` |
| `NEXT_PUBLIC_CLERK_*`         | `client`/`admin`     |
| `NEXT_PUBLIC_STRIPE_*`        | `client`             |
| `KAFKA_CONNECTION_TIMEOUT`    | optional (default 3000) |
| `KAFKA_REQUEST_TIMEOUT`       | optional (default 25000) |
| `KAFKA_SESSION_TIMEOUT`       | optional (default 30000) |
| `KAFKA_HEARTBEAT_INTERVAL`    | optional (defaults to sessionTimeout / 3) |

A `.env.example` for the database URL lives at `packages/product-db/.env.example`.

### Database setup

```sh
pnpm --filter @repo/product-db db:generate   # generate Prisma client
pnpm --filter @repo/product-db db:migrate    # apply migrations
```

### Run everything

```sh
pnpm dev
```

Or run a single app/service with `--filter`:

```sh
pnpm dev --filter=client
pnpm dev --filter=admin
pnpm dev --filter=product-service
pnpm dev --filter=order-service
pnpm dev --filter=payment-service
```

### Other commands

```sh
pnpm build          # build all apps/packages
pnpm lint           # lint everything
pnpm check-types    # typecheck everything
pnpm format         # format with Prettier
```

## Ports

| App / service       | Port  |
| ------------------- | ----- |
| product-service     | 8000  |
| order-service       | 8001  |
| payment-service     | 8002  |
| client              | 3002  |
| admin               | 3003  |

## Notes

- Auth is handled by **Clerk**. The `user`/`admin` distinction comes from Clerk metadata (`metadata.role`), validated server-side by `shouldBeUser` / `shouldBeAdmin` middleware in each service.
- The client-side product lists and admin data tables are currently populated with mock/hardcoded data; the services expose the real CRUD APIs.
