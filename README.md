<h1> NovelNote - A collaborative writing space </h1>

NovelNote exists to make the writing process as smooth as possible for creators through a well structured interface. The main application of this project over other similar websites is its focus on collaborative writing functionality allowing multiple authors to work seamlessly on the same work.

<h2>Main domain objects</h2>

<table> <td> Object </td> <td> Relation</td> <td> Description</td>
  <tr>  <td> Book </td> <td> Root </td> <td> Top level object.</td> </tr>
  <tr> <td> Chapter</td> <td> Book -> Chapter </td> <td> Describes one chapter of the book. </td></tr>
  <tr> <td> Scene </td> <td> Chapter -> Scene </td> <td> Smallest object in a book. A Chapter is made up of multiple scenes.</td></tr>
</table>

## Run with Docker

Docker Compose starts PostgreSQL, applies Prisma migrations, and launches the
Express API and React frontend.

1. In PowerShell, copy `.env.docker.example` to `.env.docker`:

   ```powershell
   Copy-Item .env.docker.example .env.docker
   ```

2. Replace the example PostgreSQL password and JWT secret. Use an alphanumeric
   PostgreSQL password so it can be used safely in the connection URL.
3. From the repository root, run:

   ```sh
   docker compose --env-file .env.docker up --build
   ```

4. Open `http://localhost:8080`. The API is available at
   `http://localhost:3000/api`; the frontend proxies its `/api` requests to it.

To load the public demo stories, set `SEED_USER_PASSWORD` to a password with at
least 12 characters in `.env.docker`, then run:

```sh
docker compose --env-file .env.docker --profile seed run --rm seed
```

Stop the services with `docker compose --env-file .env.docker down`. Add
`--volumes` only if you intend to delete the PostgreSQL data volume.
<h2> Technology stack</h2>

<table>
<td> Layer</td> <td> Technology</td>
<tr> <td> Frontend</td> <td> React</td></tr>
<tr> <td> Routing</td> <td> React Router v6</td></tr>
<tr> <td> API Client</td> <td> Bruno </td></tr>
<tr> <td> Backend </td> <td> ExpressJS</td></tr>
<tr> <td> ORM</td> <td> Prisma ORM</td></tr>
<tr> <td> Database </td> <td> PostgreSQL</td></tr>
  
</table>
