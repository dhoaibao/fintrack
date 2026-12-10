# Make the first admin

> **The admin app is not built yet.** The command works from the release that holds slice 2 of the [admin portal](../specs/admin-portal.md); there is nothing to sign in to until slices 3 and 4. Remove this note when they are released.

## Purpose

Give one account the admin role from the server. Later admins are granted in the admin app.

## Prerequisites

- A release that holds the command is deployed ([Deploy production](deploy-production.md)).
- The account has signed up and verified its email, and is not disabled.
- SSH access to the server as `deploy`.

## Steps

1. On the server, replace `<EMAIL>` with the account's address:

   ```sh
   cd /opt/fintrack && docker compose run --rm -T api node dist/auth/grant-admin.js <EMAIL>
   ```

2. [Enable the admin app](deploy-production.md#enable-the-admin-app), if it is not enabled yet.

The command prints the account's id, and exits with 1 when it grants nothing. The role takes effect on the account's next request. Running the command again changes nothing.

## Verify

Open `https://admin.<DOMAIN>`, pass Cloudflare Access, and sign in with the account's email and password. The user list shows, with the account marked "Quản trị viên".

## Troubleshooting

- **"No account has this email address.":** sign up with that address first, or check its spelling.
- **The command refuses the account:** its email is not verified, or it is disabled.
- **"Tài khoản này không có quyền quản trị.":** the signed-in account is not the one the command was run for.
- **The account only signs in with Google:** set a password with "Quên mật khẩu" in the main app. The admin app has no Google sign-in.
- **No admin can sign in:** run the command again for a verified account.
