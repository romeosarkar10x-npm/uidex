# Repository instructions

For every commit you create, set both the author and committer to your agent identity and disable commit signing for that invocation. For Codex, use the following command with an appropriate message.

```sh
GIT_AUTHOR_NAME=Codex GIT_AUTHOR_EMAIL=codex@openai.com \
GIT_COMMITTER_NAME=Codex GIT_COMMITTER_EMAIL=codex@openai.com \
git commit --no-gpg-sign -m "Describe the change"
```

Apply these overrides per commit. Preserve the user's repository and global Git configuration.
