# Transaction Processor

A TypeScript service that reads transaction records from a CSV file, looks each
username up in PostgreSQL via Prisma, and either extends the expiry date for
existing users or creates a new record for new users.

---

## Tech stack

- **Language:** TypeScript (Node.js >= 18)
- **Database:** PostgreSQL >= 13
- **ORM:** Prisma
- **CSV parsing:** `csv-parse`
- **Testing:** Jest + ts-jest

---

## Project structure

```
backend/
├── prisma/
│   ├── migrations/
│   │   └── 20260418000000_init/migration.sql   # Pre-generated initial migration
│   ├── schema.prisma                           # Data model
│   └── seed.ts                                 # prisma db seed
├── src/
│   ├── config/
│   │   └── env.ts                              # Environment loading
│   ├── domain/
│   │   ├── entities/
│   │   │   ├── Transaction.ts
│   │   │   └── User.ts
│   │   └── enums/
│   │       └── Plan.ts                         # Re-exports Prisma's Plan + duration map
│   ├── infrastructure/
│   │   └── database/
│   │       ├── PrismaExecutor.ts               # Prisma.TransactionClient alias
│   │       └── PrismaService.ts                # PrismaClient wrapper
│   ├── repositories/
│   │   ├── ProcessedTransactionRepository.ts
│   │   └── UserRepository.ts
│   ├── services/
│   │   ├── CsvReaderService.ts
│   │   ├── ExpiryCalculator.ts
│   │   ├── TransactionProcessorService.ts      # Orchestrator
│   │   └── TransactionValidator.ts
│   ├── utils/
│   │   ├── Logger.ts
│   │   └── dateHelpers.ts                      # YYYY-MM-DD <-> Date conversions
│   └── index.ts                                # Composition root
├── tests/
│   └── services/
│       ├── ExpiryCalculator.test.ts
│       ├── TransactionProcessorService.test.ts
│       └── TransactionValidator.test.ts
├── transactions.csv
├── jest.config.js
├── tsconfig.json
├── package.json
├── .env.example
└── README.md
```

Layered architecture with a composition root in [src/index.ts](src/index.ts).
Services hold business logic, repositories own data access (through Prisma),
and the composition root wires everything together. Every collaborator is
injected via the constructor, so the processor is fully testable without a
running database.

---

## Setup

### 1. Install dependencies

```bash
npm install
```

`postinstall` automatically runs `prisma generate` and emits the typed client
into `node_modules/.prisma/client`.

### 2. Configure the environment

```bash
cp .env.example .env
```

| Variable       | Default                                                              | Description                       |
|----------------|----------------------------------------------------------------------|-----------------------------------|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/camel_finance`        | PostgreSQL connection string      |
| `CSV_PATH`     | `./transactions.csv`                                                 | Path to the CSV file to process   |

### 3. Apply migrations

The initial migration is pre-committed in
[prisma/migrations/20260418000000_init](prisma/migrations/20260418000000_init).
To apply it on any environment:

```bash
npm run db:migrate
```

During development, to create new migrations from schema changes:

```bash
npm run db:migrate:dev
```

### 4. Seed sample data (optional)

Inserts the three existing users from the spec via `prisma db seed`:

```bash
npm run db:seed
```

---

## Running the processor

```bash
npm run dev          # ts-node, no build step
```

Or compile first and run the production build:

```bash
npm run build
npm start
```

Point at a different CSV file via env var:

```bash
CSV_PATH=./path/to/your/file.csv npm run dev
```

---

## Running tests

```bash
npm test
```

Service tests mock `PrismaService.$transaction` and the repositories, so no
PostgreSQL instance is required to run the suite.

---

## Processing rules

For each CSV row, the processor:

1. **Validates** the row (`TransactionValidator`) — skips rows with a missing
   `transaction_id`, `username`, `plan`, unknown plan value, malformed date, or
   non-numeric amount.
2. Opens an **interactive Prisma transaction** with `Serializable` isolation,
   which protects concurrent runs from racing on the same username.
3. **Deduplicates** by checking the `processed_transactions` table.
4. Branches on whether the user exists:
   - **Exists** → add 30 or 365 days to the stored `expiry_date`, update the
     user, and mark the transaction as processed.
   - **Not found** → calculate expiry from `transaction_date + plan duration`,
     create a new user, and mark the transaction as processed.
5. Logs each action, warnings for skipped rows and email mismatches, and a
   final summary.

Email mismatches on existing users are logged as warnings but do not overwrite
the stored email, per the spec.

---

## Concurrency

Prisma does not surface `SELECT ... FOR UPDATE` directly; instead, the service
runs each row inside an interactive transaction at `Serializable` isolation.
If two processes try to update the same user at the same time, PostgreSQL
raises a serialization failure on one of them and the service records that
transaction as skipped with the underlying error.

---

## Sample log output

Logs are written both to the console and to `logs/run_<timestamp>.log`.

```
[2026-04-15 10:30:00] [INFO] === Transaction Processing Started ===
[2026-04-15 10:30:00] [INFO] CSV loaded: 6 transactions
[2026-04-15 10:30:01] [INFO] UPDATED: john_doe — expiry: 2026-05-10 → 2026-06-09
[2026-04-15 10:30:01] [INFO] UPDATED: jane_smith — expiry: 2027-04-11 → 2028-04-10
[2026-04-15 10:30:01] [INFO] UPDATED: alex_kumar — expiry: 2026-05-01 → 2026-05-31
[2026-04-15 10:30:01] [INFO] UPDATED: john_doe — expiry: 2026-06-09 → 2026-07-09
[2026-04-15 10:30:02] [INFO] CREATED: new_user_01 — expiry: 2027-04-14
[2026-04-15 10:30:02] [INFO] CREATED: priya_patel — expiry: 2026-05-14
[2026-04-15 10:30:02] [INFO] === Summary: 4 updated, 2 created, 0 skipped ===
```

---

## Scheduling

Wire `npm run dev` (or `npm start`) into your scheduler of choice — cron, a
systemd timer, a container orchestrator CronJob, or a Node-side scheduler such
as `node-cron`.

Example cron entry (daily at 02:00):

```
0 2 * * * cd /opt/transaction-processor && /usr/bin/node dist/src/index.js >> logs/cron.log 2>&1
```
