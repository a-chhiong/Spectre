# {{projectName}} — Database Guide

[TOC]

## Overview

Describe the schema, ownership, and key relationships.

## ER Diagram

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
  CUSTOMERS ||--o{ ORDERS : places
  CUSTOMERS {
    int id PK
    string email
  }
  ORDERS {
    int id PK
    int customer_id FK
    decimal total
  }

  classDef core fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
  class CUSTOMERS,ORDERS core
```
