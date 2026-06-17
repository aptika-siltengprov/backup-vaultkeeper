Status: ready-for-agent

## What to build

Create the "Create Key" dialog — a modal that allows the operator to generate a new App Key with a label, and displays the raw key value exactly once.

**Dialog component:**

Build a dialog (using the existing shadcn/ui `Dialog` primitive) with two states:

1. **Input state**: A form with a single text input for the label (required, trimmed, 1-50 characters). Submit button calls `POST /api/apps/:appId/keys` with the label.

2. **Reveal state**: After successful creation, the dialog transitions to show the raw key value in a read-only, selectable text field. Include a "Copy to clipboard" button that copies the raw key. Display a prominent warning: "Copy this key now. You won't be able to see it again."

**Behavior:**

- The dialog is triggered by the "Create Key" button on the App Detail page (issue 05).
- On submit: POST to the backend. On success, transition from input state to reveal state.
- On dismiss (close button, escape key, click outside): clear the raw key from component state. The raw key is never recoverable after dismissal.
- After dismissal: call `router.invalidate()` to refresh the keys table, showing the new key's prefix.
- On error: display the error message inline (e.g., duplicate label error) without leaving the input state.

**Frontend service:**

Create a service function (e.g., `create-app-key.ts`) following the existing pattern in `frontend/src/services/`. This function handles the `POST /api/apps/:appId/keys` call and returns the result.

**Tests:**

- Dialog opens in input state when triggered
- Label input validates (required, non-empty after trim)
- Submit with valid label calls the API
- On success: transitions to reveal state with raw key displayed
- Copy button copies the key to clipboard
- Warning message is visible in reveal state
- Dismissing dialog clears raw key from state
- On error: error message displayed, stays in input state
- After dismiss: keys table refreshes with new key

## Acceptance criteria

- [ ] Create Key dialog component with input and reveal states
- [ ] Label validation (required, trimmed, 1-50 chars)
- [ ] Successful creation transitions to reveal state showing raw key
- [ ] Copy to clipboard button works
- [ ] Warning message displayed in reveal state
- [ ] Dismissing dialog clears raw key and refreshes the table
- [ ] Error handling displays inline errors without leaving input state
- [ ] Frontend service function created for the API call
- [ ] All specified tests pass

## Blocked by

- [05-app-detail-page](./05-app-detail-page.md)
