# Images pinned by digest (handbook decision 0014); Dependabot updates both lines.
FROM ghcr.io/astral-sh/uv:0.13.15@sha256:9e1afff0fa28872489c48436636abdb8b81f1a7cb4ad2052e73cb28b834f0027 AS uv

# Node.js 26 with git and the CA certificates the fetch of the stock profiles needs.
FROM docker.io/library/node:26.15.0-bookworm@sha256:b355f0cc26c413eda7a4e04be3d14a992b5aa37ee2a5d772f626f01f77c47255

COPY --from=uv /uv /uvx /usr/local/bin/

# pnpm runs the version that packageManager in site/package.json pins; this install only starts it. npm ci installs it
# pinned by hash from pnpm/package-lock.json. Its commands are linked into /usr/local/bin, which login shells keep on
# PATH.
COPY pnpm/package.json pnpm/package-lock.json /opt/pnpm/
RUN npm ci --prefix /opt/pnpm --no-audit --no-fund && npm cache clean --force \
    && ln -s /opt/pnpm/node_modules/.bin/pn /opt/pnpm/node_modules/.bin/pnpm /opt/pnpm/node_modules/.bin/pnpx \
        /opt/pnpm/node_modules/.bin/pnx /usr/local/bin/

# The image's own non-root user.
USER node
