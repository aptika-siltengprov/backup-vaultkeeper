# Writing Tests with AI

Source: https://main.vitest.dev/guide/learn/writing-tests-with-ai

## Providing Context

When prompting AI to write tests, provide context for best results:
1. **Source file:** The full implementation and its dependencies.
2. **Existing tests:** Help AI match conventions (e.g., `describe`, `it`, mock usage).
3. **Config files:** Include `vitest.config.ts`, especially for globals, environment, or setupFiles.
4. **Agent guidelines:** If the project has an `AGENTS.md` (which we do!), it helps align the output.

## Prompting Best Practices

Be specific about what scenarios to cover, edge cases, and which tools to use.

**Vague:** "Write tests for `userService.js`"

**Better:** "Write tests for the `createUser` function in `userService.js`. Cover validation errors (missing name, invalid email format, duplicate email), the successful creation path, and verify that the password is hashed before being stored."

### Nudging the AI

- **Ask for edge cases:** "Include tests for empty inputs, boundary values, and error handling."
- **Mention Vitest features:** "Use `toMatchInlineSnapshot` for error messages" or "use `test.each` for different formats".
- **Describe the structure:** "Group tests by method using `describe` blocks" or "use `test.extend` fixtures".
- **Mention async:** Remind it if the function is async so it uses `async`/`await` and `.resolves`/`.rejects`.
- **Set constraints:** "Test against the real implementation, don't mock any modules."
