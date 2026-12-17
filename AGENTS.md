# Repository instructions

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
