# hvaskerder server. Build context is the REPO ROOT (the image copies server/ and skills/):
#   docker build --platform linux/amd64 -f server/Dockerfile -t hvaskerder-server .
# (Google Chrome stable ships for amd64 only.) Railway: RAILWAY_DOCKERFILE_PATH=/server/Dockerfile,
# root directory unset. See server/README.md.
FROM oven/bun:1.4.3-debian

# The instagram skill reads its posts with this program (https://github.com/hoaj/instagram-posts-plugin); a newer one is a new number and checksum here.
ARG INSTAGRAM_POSTS_VERSION=0.1.1
ARG INSTAGRAM_POSTS_SHA256=9937b464a1963048b0707f196ac821d94f9cfe1fa6e4e1c7146c66a82e72e96d
# The eventbrite skill reads Eventbrite's search with this program (https://github.com/hoaj/eventbrite-plugin), pinned the same way.
ARG EVENTBRITE_VERSION=0.2.2
ARG EVENTBRITE_SHA256=64767a2aeeef6c8e552ee4bd807e893e457f36811d59a636852799df88425960
# The luma skill reads Luma with this program (https://github.com/hoaj/luma-plugin), pinned the same way.
ARG LUMA_VERSION=0.2.0
ARG LUMA_SHA256=67321c12220977f712e919c468826cb188fd5c8238815f9afe131c66c034afd6
# The meetup skill reads Meetup with this program (https://github.com/hoaj/meetup-plugin), pinned the same way.
ARG MEETUP_VERSION=0.1.1
ARG MEETUP_SHA256=83e66f4471fbea3d914079c6880a9bfea0130350a5c8ac870f8b2db6144d8928
# The fbgroups skill reads public Facebook groups with this program (https://github.com/hoaj/facebook-groups-plugin), pinned the same way.
ARG FACEBOOK_GROUPS_VERSION=0.2.1
ARG FACEBOOK_GROUPS_SHA256=f5c0e7403ad1da87849dd0eb3bcb02441f76cd8e5865d9b1877b188504e61f61

# Google Chrome stable from Google's apt repo (installs to /opt/google/chrome/chrome) and Noto fonts.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg fonts-noto-core \
 && curl -fsSL https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /usr/share/keyrings/google.gpg \
 && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google.gpg] https://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends google-chrome-stable \
 && curl -fsSL -o /usr/local/bin/instagram-posts "https://github.com/hoaj/instagram-posts-plugin/releases/download/v${INSTAGRAM_POSTS_VERSION}/instagram-posts-linux-x64" \
 && echo "${INSTAGRAM_POSTS_SHA256}  /usr/local/bin/instagram-posts" | sha256sum -c - \
 && chmod 755 /usr/local/bin/instagram-posts \
 && curl -fsSL -o /usr/local/bin/eventbrite "https://github.com/hoaj/eventbrite-plugin/releases/download/v${EVENTBRITE_VERSION}/eventbrite-linux-x64" \
 && echo "${EVENTBRITE_SHA256}  /usr/local/bin/eventbrite" | sha256sum -c - \
 && chmod 755 /usr/local/bin/eventbrite \
 && curl -fsSL -o /usr/local/bin/luma "https://github.com/hoaj/luma-plugin/releases/download/v${LUMA_VERSION}/luma-linux-x64" \
 && echo "${LUMA_SHA256}  /usr/local/bin/luma" | sha256sum -c - \
 && chmod 755 /usr/local/bin/luma \
 && curl -fsSL -o /usr/local/bin/meetup "https://github.com/hoaj/meetup-plugin/releases/download/v${MEETUP_VERSION}/meetup-linux-x64" \
 && echo "${MEETUP_SHA256}  /usr/local/bin/meetup" | sha256sum -c - \
 && chmod 755 /usr/local/bin/meetup \
 && curl -fsSL -o /usr/local/bin/facebook-groups "https://github.com/hoaj/facebook-groups-plugin/releases/download/v${FACEBOOK_GROUPS_VERSION}/facebook-groups-linux-x64" \
 && echo "${FACEBOOK_GROUPS_SHA256}  /usr/local/bin/facebook-groups" | sha256sum -c - \
 && chmod 755 /usr/local/bin/facebook-groups \
 && apt-get purge -y --auto-remove curl gnupg \
 && rm -rf /var/lib/apt/lists/*
ENV SITE_CLI_CHROME=/opt/google/chrome/chrome

WORKDIR /app
# One writable state folder per skill (the skills write their state under SITE_CLI_HOME = <stateRoot>/<skill>, by default /tmp/hvaskerder-state/<skill>).
RUN mkdir -p /tmp/hvaskerder-state && chown -R bun:bun /app /tmp/hvaskerder-state
USER bun

# The collector imports each skill's cli/src by path, so the image holds server/ and skills/. The server has
# its own node_modules and the skills share one (install-skills.ts), production only. Dependencies are installed before the sources are copied
# where a lockfile is enough, so a code change does not reinstall them.
COPY --chown=bun:bun package.json bun.lock ./
COPY --chown=bun:bun server/package.json server/bun.lock server/
RUN cd server && bun install --frozen-lockfile --production
COPY --chown=bun:bun skills/ skills/
COPY --chown=bun:bun server/scripts/install-skills.ts server/scripts/
RUN bun server/scripts/install-skills.ts
COPY --chown=bun:bun server/ server/
# The map data (tiles, fonts, sprites) is a release asset, pinned by tag and SHA-256 in each city's server/cities/<city>/map.json. After the
# COPY, so that a server/map/ on the machine that builds never stands in for the pinned one.
RUN bun server/scripts/get-map.ts

ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
CMD ["bun", "server/src/index.ts"]
