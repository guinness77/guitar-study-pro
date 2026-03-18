---
created: 2026-03-17T18:15:23.429Z
title: Investigar carregamento lento da página leads
area: ui
files:
  - src/app/admin/leads/page.tsx
  - src/app/api/leads/route.ts
---

## Problem

A página de leads no admin do SuperQuiz está com carregamento lento. Precisa investigar a causa raiz - pode ser query SQL sem paginação adequada, volume grande de dados carregados de uma vez, falta de índices no banco, ou renderização pesada no frontend.

## Solution

TBD - Investigar:
1. Verificar queries Prisma na API de leads (paginação, filtros, includes desnecessários)
2. Checar índices no SQLite para tabela Lead
3. Profiling do frontend (quantidade de dados renderizados, re-renders)
4. Verificar se há N+1 queries
5. Considerar lazy loading / virtualização de lista se volume for grande
