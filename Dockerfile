# Comut — image du backend (API + front statique optionnel)
FROM node:22-alpine

WORKDIR /app

# Aucune dépendance npm : le backend n'utilise que les modules natifs de Node.
COPY package.json ./
COPY server ./server
COPY index.html manifest.webmanifest sw.js icon.svg README.md ./
COPY css ./css
COPY js ./js

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_DIR=/data \
    SERVE_CLIENT=1 \
    TRUST_PROXY=1

VOLUME ["/data"]
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
