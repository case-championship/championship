<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Overview of the project

The project is a simple service that seats between beauty shop and their customers.

A beauty shop is contacting us for creating account for them. We give them unique token,
they can use it to sign in into account. Beauty shop employee can use control panel to enter
information of their beauty-masters, services that they provide, etc. (this data you can find in section **Database structure**)
This information we save into database.

The beauty shop also gets unique link that they can use on their landing site. This link is
for customers. Following the link customer goes to order page where he can book a service. Information
about available dates, masters and services our project grabs from database. You can see the interconnection:
beauty shop employee enters information about them, we work with this data and customer can conviniently order
a service

In result server must have endpoints:
- For beauty shop where they put data about them
- For customer that goes to unique beauty shop link where he can order an service

## Database structure

table `Masters`:
- id
- name
- phone

table `Customers`:
- id
- name
- phone

table `Services`:
- name
- duration
- price

*What services can master offer*
table `Master-Service`:
- master_id
- service_id

table `Orders`:
- customer_id
- master_id
- service_id
- datetime

## Frontend

Minimalistic design using shadcn components
