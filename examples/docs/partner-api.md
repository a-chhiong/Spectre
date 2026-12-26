# Spectre Commerce Partner API

Coexisting **JSON** OpenAPI 3.0.3 specification (`openapi/openapi.json`) for warehouse inventory synchronization, carrier shipment lookups, and signed order lifecycle webhooks.

> **Note:** This spec reuses **`components/schemas/order.yaml`** (YAML) and **`components/schemas/error.json`** (JSON) directly inside a JSON root document, proving cross-format `$ref` resolution in Spectre.

## Partner Authentication

Pass your assigned partner key in every request header:

```http
X-Partner-Key: pk_live_example_123456
```

## Webhook Signatures (`POST /webhooks/orders`)

Every outbound webhook includes an `X-Spectre-Signature` header formatted as `sha256=<hex>`. Compute HMAC-SHA256 over the **raw UTF-8 request body** using your webhook signing secret and compare in constant time before processing.

| Event | Trigger | Retry Policy |
| :--- | :--- | :--- |
| `order.created` | Customer submits checkout | 5 attempts, exponential backoff |
| `order.paid` | Payment capture confirmed (`txn_*`) | 5 attempts, exponential backoff |
| `order.shipped` | Carrier label generated (`DHL Express`) | 5 attempts, exponential backoff |
| `order.canceled` | Order canceled before dispatch | 5 attempts, exponential backoff |

## Related Files

- Root JSON spec: `openapi/openapi.json`
- Shared order schema (YAML): `openapi/components/schemas/order.yaml`
- Shared RFC 7807 error schema (JSON): `openapi/components/schemas/error.json`
- Sample webhook order payload: `data/sample.json`
