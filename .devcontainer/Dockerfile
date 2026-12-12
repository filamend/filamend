# Images pinned by digest (handbook decision 0014); Dependabot updates both lines.
FROM ghcr.io/astral-sh/uv:0.13.13@sha256:b22461f453ec935bce4a4c3f81f6a0b108868936a28d19ba268187a561bb27af AS uv

# Node.js 26 with git and the CA certificates the fetch of the stock profiles needs.
FROM docker.io/library/node:26.15.0-bookworm@sha256:b355f0cc26c413eda7a4e04be3d14a992b5aa37ee2a5d772f626f01f77c47255

COPY --from=uv /uv /uvx /usr/local/bin/

# pnpm runs the version that packageManager in site/package.json pins; this install only starts it.
RUN npm install --global --no-audit --no-fund pnpm@12.28.0 && npm cache clean --force

# The image's own non-root user.
USER node
