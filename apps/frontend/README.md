# MeeAtWork - Frontend Dashboard

This directory contains the React client-side application for MeeAtWork — an all-in-one personal multitool for everyday jobs, tasks, development workflows, and backup management.

## Technologies Used

- **Framework**: React 19 + Vite 8
- **Routing**: TanStack Router v1
- **Styling**: TailwindCSS v4 + shadcn/ui + tw-animate-css
- **Form Management**: TanStack Form + Zod validation
- **Data Grid**: TanStack Table (DataTable primitive)
- **Icons**: Remix Icons (`@remixicon/react`)
- **Testing**: Vitest + Testing Library React + JSDOM

## Project Structure

- `src/components/ui/` - shadcn/ui primitives.
- `src/layouts/` - Layout shells containing page structures.
- `src/pages/` - Page routes.
- `src/routes/` - TanStack Router definitions and layout mappings.
- `src/services/` - Client API service integration modules.

## Getting Started

Please refer to the [Root README.md](../README.md) for full system setup, local development execution, and client integration guides.

### Local Development Commands (within this directory)

- **Start Dev Server**: `npm run dev`
- **Build Production Bundle**: `npm run build`
- **Run Tests**: `npm run test`
- **Lint**: `npm run lint`
- **Format Check**: `npm run format:check`
