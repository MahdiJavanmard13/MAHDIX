# MAHDIX API

Cloudflare Worker backend for the MAHDIX chat interface.

## Endpoint

- `GET /health` — health check
- `POST /api/chat` — chat completion; accepts JSON `{ "message": "..." }`

## Cloudflare setup

1. Deploy this Worker from this repository with Wrangler.
2. Confirm the Workers AI binding named `AI` is enabled.
3. Set `ALLOWED_ORIGINS` to the exact deployed MAHDIX frontend origin(s), comma-separated. The checked-in defaults only allow local development.
4. Configure the frontend to call the Worker URL at `/api/chat`, or attach the Worker to the frontend's same-origin route.
5. Test `GET /health`, then send a Persian and an English message.

The model provider is selected through `MODEL_PROVIDER`; the initial adapter is `workers-ai`. `MODEL_NAME` selects the Workers AI model. Additional providers can be added behind the same API without changing the frontend contract.

## Security notes

- No provider API key is stored in the repository.
- CORS is restricted to the configured origins.
- Request bodies are validated and chat history is capped.
- Configure an edge rate limit before exposing the endpoint publicly. CORS is not authentication and does not prevent non-browser clients from calling the API.
