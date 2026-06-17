Status: ready-for-agent

## What to build

Add a "Manage Keys" action to the existing App list row dropdown, allowing operators to navigate directly from the Apps table to an App's detail page.

**Row action update:**

In the existing App list columns component, add a "Manage Keys" item to the `DropdownMenu` (alongside the existing "Edit" and "Delete" items). When clicked, navigate to `/apps/:id` using TanStack Router's navigation (e.g., `useNavigate` or `<Link>`).

The `getColumns` function signature may need to accept an additional callback or use router navigation internally.

**Tests:**

- Row action dropdown contains "Manage Keys" alongside "Edit" and "Delete"
- Clicking "Manage Keys" navigates to the App Detail page for that App's ID
- The action is available for all Apps (active and inactive)

## Acceptance criteria

- [ ] "Manage Keys" item added to the App list row action dropdown
- [ ] Clicking "Manage Keys" navigates to `/apps/:id`
- [ ] Action available for all App statuses
- [ ] All specified tests pass

## Blocked by

- [05-app-detail-page](./05-app-detail-page.md)
