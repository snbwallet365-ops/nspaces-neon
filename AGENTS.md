<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep the workspace under the client-only authenticated layout and email/password sign-in at `/auth`; validated Cloud sessions grant access, never embedded credentials or client-side roles.
- Keep one root auth listener and clear protected query caches before signing out so expired sessions cannot restore protected views.
