# Infrastructure & Network Topology Runbook

This runbook documents the **Smart Ticketing Platform (`智慧票務平台`)** deployment topologies across **PRD**, **SIT**, and **UAT**, and also serves as the canonical QA fixture for Windows-style relative asset and link resolution.

## Navigation Checks

- Back to workspace landing page (POSIX): [Workspace README](../README.md)
- Back to workspace landing page (Windows backslash): [Workspace README](..\README.md)
- Related PlantUML deployment source (CJK folder): [diagrams/測試/deployment.puml](../diagrams/測試/deployment.puml)

> [!TIP]
> Open this file in the **web app**, **Tauri desktop app**, or **VS Code extension** (`Spectre: Open Preview`) to confirm that backslash separators, CJK characters, and parentheses all resolve to local workspace assets.

## Environment Topologies

### Production (PRD)

![智慧票務平台 CI-網路拓撲 (PRD)](..\diagrams\topology\智慧票務平台_CI-網路拓撲(PRD).webp)

### System Integration Testing (SIT)

![智慧票務平台 CI-網路拓撲 (SIT)](..\diagrams\topology\智慧票務平台_CI-網路拓撲(SIT).webp)

### User Acceptance Testing (UAT)

![智慧票務平台 CI-網路拓撲 (UAT)](..\diagrams\topology\智慧票務平台_CI-網路拓撲(UAT).webp)

## Environment Comparison

| Environment | Purpose | Primary Database | Webhook Target |
| :--- | :--- | :--- | :--- |
| **PRD** | Live customer traffic | PostgreSQL Primary + Read Replica | `partners.spectre-commerce.example` |
| **UAT** | Pre-release business acceptance | PostgreSQL Staging | `sandbox-partners.spectre-commerce.example` |
| **SIT** | Automated integration suite | Ephemeral PostgreSQL | Mock webhook sink |
