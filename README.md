# AlocaWeb

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.1.4.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Aloca Web — notas do projeto

### Rodando

| Comando | O que faz |
| --- | --- |
| `npm start` | dev server contra a API local (`http://localhost:3000`) |
| `npm run start:remote` | dev server contra a API de **produção**, via proxy do `proxy.conf.json` |
| `npm run build` | build de produção (usa `environment.prod.ts`) |
| `npm test` | testes unitários |
| `ALOCA_E2E=1 npm test` | inclui o teste de integração contra a API real (cria um usuário) |

O modo `start:remote` existe porque a API não devolve headers de CORS para
`http://localhost:4200`: o navegador não pode falar direto com ela em
desenvolvimento. O proxy do dev-server resolve isso do lado do servidor. Ao
publicar na Vercel, o domínio precisa entrar no `CORS_ORIGIN` da API.

### Autenticação

- Tokens em `localStorage` (chave `aloca.auth`). Trade-off documentado em
  `src/app/core/services/token-storage.service.ts`.
- O refresh token da API é rotacionado e de uso único. A renovação é
  single-flight: um único `POST /auth/refresh` atende todas as requisições que
  tomarem 401 ao mesmo tempo, e um lock (`navigator.locks`) serializa também
  entre abas.
- Nenhuma requisição tem `timeout`: a API hiberna no free tier do Render e a
  primeira chamada pode levar ~50s. Passando de 5s, o app exibe um aviso
  explicando a demora.
