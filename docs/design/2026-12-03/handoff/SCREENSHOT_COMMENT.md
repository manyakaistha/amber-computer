# Publish visual evidence on issue #56

The owner requested screenshots and images in the issue whenever a design changes. Publish these after each visual slice, before claiming that slice is visually complete.

## Capture and publish

1. Capture the actual local app with sandbox data. Keep the unedited original PNG under a unique ignored `var/ux-proof/` directory. Record the app SHA, working-tree changes, URL, viewport, device scale, data mode, and the action that established the state.
2. Capture before and after at the same viewport and comparable state. Add a 390×844 capture and a relevant decision/error/reconnect state. Use a short recording for behaviors a still cannot prove if the tooling supports it.
3. Inspect the PNGs. Exclude credentials, bearer tokens, real recipient/customer data, private endpoint details, and unrelated personal information. Use the sandbox rather than painting over broken behavior.
4. Publish selected PNGs through GitHub's authenticated issue attachment mechanism if supported by the active browser/tooling. Do not invent a `gh` image-upload command or assume a Markdown path uploads a file.
5. A fallback is selected PNGs committed to a dedicated evidence path on the private implementation branch, with immutable commit links. Try repository-backed Markdown images, and verify that the intended collaborator can actually see the embedded image. Private raw URLs are not guaranteed to render through GitHub's image proxy. If they do not, use authenticated attachments or mark inline publication blocked with working authenticated file links.
6. Reopen/read the issue in an authorized reviewer context and confirm every image renders. Preserve the actual image/attachment URL in the comment. Do not publish to a public image host or change repository visibility to make it work.
7. Post the comment below. Link the implementation PR and state remaining issues. Acknowledge subsequent owner feedback and publish new images after revisions.

If the current host cannot publish or inspect issue attachments, state that limitation explicitly. Evidence stored locally or committed with a link is useful, but does not satisfy the requested inline-image delivery until rendering is verified.

## Comment template

Replace every placeholder. Use Markdown image syntax with the actual returned image URL, never a local path.

```markdown
@manyakaistha Design slice <phase>: <changed user outcome>

App branch/SHA: <branch, full app SHA, dirty state if any>
PR: <URL>
Evidence: <immutable image commit or authenticated attachment URLs>
Data: <sandbox fixture / mock-provider mode>, <project/job>

Before, desktop <viewport and device scale>:
![Before: <task and state>](<actual image URL>)

After, same desktop state:
![After: <task and state>](<actual image URL>)

Narrow <viewport and device scale>:
![Narrow: <task and state>](<actual image URL>)

Important state:
![<stale approval / unknown effect / offline / other actual state>](<actual image URL>)

Changed behavior: <what the user now understands and can do>.
Observed path: <input, actions, resulting persisted record and visible outcome>.
Verification: <exact commands and observed results, or NOT RUN with reason>.
Image rendering: <where/how the issue image display was verified>.
Remaining: <unresolved or held scope>.
Feedback requested: <one concrete visual or interaction decision, if needed>.
```

Mockups and reference images are permitted alongside the app images but must be labeled. They do not prove a working application. No screenshots were created during this planning-only audit.
