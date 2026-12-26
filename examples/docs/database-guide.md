# Spectre Commerce & Smart Ticketing — Database Guide

[TOC]

## Two DBML Organization Patterns Side by Side

Spectre supports both **monolithic single-file schemas** and **distributed multi-file schemas** in the same workspace without shadowing each other:

| Pattern | Entrypoint | Domain | Tables | When to use |
| :--- | :--- | :--- | :---: | :--- |
| **Monolithic** | `dbml/ecommerce.dbml` | Spectre Commerce (`core`, `info`, `product`, `cart`, `review`, `wishlist`) | 18 | Small-to-medium apps, single database repo, easy copy/share |
| **Distributed** | `dbml/ticketing/index.dbml` | Smart Ticketing (`iam`, `catalog`, `booking`) | 9 | Microservices or multi-team repos using `use * from './...'` |

## 1. Monolithic E-Commerce (`dbml/ecommerce.dbml`)

The single-file schema preserves full PostgreSQL richness:

- **6 schemas** (`core`, `info`, `product`, `cart`, `review`, `wishlist`)
- **2 enums** (`core.products_status`, `core.orders_status`)
- **8 `TableGroup`s** with inline descriptions
- **Composite primary key index** on `product.product_tags_map`
- **Multi-line Markdown notes** including SQL `INSERT` examples on `core.users`

> [!NOTE]
> The `records { ... }` block inside `core.users` is intentionally commented out because upstream `@dbml/core` v8.3.0 throws a syntax error on `records`.

## 2. Distributed Smart Ticketing (`dbml/ticketing/`)

The ticketing schema splits ownership across three domain modules imported by `index.dbml`:

```dbml
use * from './identity'   // Auth / IAM team
use * from './events'     // Event Ops team
use * from './bookings'   // Ticketing & Checkout team
```

Opening `dbml/ticketing/index.dbml` — or any child file inside `dbml/ticketing/` — compiles the full cross-domain ERD while keeping `dbml/ecommerce.dbml` completely independent.

## Core Ticketing ER Overview

```mermaid
---
config:
  theme: base
  themeVariables:
    primaryColor: "#fef3c7"
    primaryTextColor: "#78350f"
    primaryBorderColor: "#d97706"
    lineColor: "#64748b"
---
erDiagram
  IAM_USERS ||--o{ BOOKING_ORDERS : places
  BOOKING_ORDERS ||--o{ BOOKING_TICKETS : contains
  CATALOG_EVENTS ||--o{ BOOKING_TICKETS : schedules
  CATALOG_SEAT_TIERS ||--o{ BOOKING_TICKETS : prices
  BOOKING_ORDERS ||--o{ BOOKING_PAYMENTS : settles

  IAM_USERS {
    int id PK
    string email
    string display_name
  }
  CATALOG_EVENTS {
    int id PK
    string title
    string status
  }
  CATALOG_SEAT_TIERS {
    int id PK
    string name
    decimal unit_price
  }
  BOOKING_ORDERS {
    string id PK
    int user_id FK
    decimal total_amount
  }
  BOOKING_TICKETS {
    string id PK
    string order_id FK
    string seat_label
  }
  BOOKING_PAYMENTS {
    int id PK
    string order_id FK
    decimal amount
  }
```
