# Repository instructions

## Before implementing a change

1. Read [ARCHITECTURE.md](ARCHITECTURE.md) first. Trace the affected behavior through the current code and tests. Check which layer owns it and whether an existing capability, contract, or component already covers it.
2. Before writing code, explain the proposed behavior and ask the user about open decisions that affect the design, compatibility, or user experience. Give a recommendation and explain the tradeoff. Wait for the user's answer before implementing the affected behavior. Use answers already given in the conversation and resolve factual questions from the repository.
3. For database features, check how the UI should behave when a driver lacks support. Use connection capabilities to control availability. If a new capability is needed, agree on its meaning and fallback with the user first.

Keep [ARCHITECTURE.md](ARCHITECTURE.md) current when changing package responsibilities, connection capabilities, or how data flows between layers.

## Commits

Before finishing a task that changes repository files, commit all changes made for the task unless the user asks you to leave them uncommitted. Preserve unrelated working-tree changes.

For every commit you create, set both the author and committer to your agent identity and disable commit signing for that invocation. For Codex, use the following command with an appropriate message.

```sh
GIT_AUTHOR_NAME=Codex GIT_AUTHOR_EMAIL=codex@openai.com \
GIT_COMMITTER_NAME=Codex GIT_COMMITTER_EMAIL=codex@openai.com \
git commit --no-gpg-sign -m "Describe the change"
```

Apply these overrides per commit. Preserve the user's repository and global Git configuration.

## UI conventions

- Style React UI with Tailwind utilities and use the prefix configured for the app or package.
- Give every React component that renders UI a DOM element with `data-component="ComponentName"`, using its exact React name. Keep the marker on each rendered branch and preserve child components’ own markers.
- Use square corners throughout the UI, including buttons, form controls, dialogs, menus, cards, and other containers. Apply `rounded-none` at UI boundaries and include descendants so browser defaults also resolve to zero radius.
- Name components for the part of the UI they render. Split independently reusable pieces such as column headers and result tabs into their own components, and keep editor integration and grid interaction logic in hooks.
