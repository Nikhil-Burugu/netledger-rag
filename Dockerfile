FROM rust:1-slim-bookworm AS rust-build
WORKDIR /build
COPY rust/cidr-check/ .
RUN cargo test && cargo build --release

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY pyproject.toml .
RUN python -c "import tomllib, subprocess, sys; deps = tomllib.load(open('pyproject.toml', 'rb'))['project']['dependencies']; subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--no-cache-dir', *deps])"
COPY src ./src
COPY data ./data
COPY tests ./tests
COPY --from=rust-build /build/target/release/cidr-check /usr/local/bin/cidr-check
ENV RAG_ROOT=/app PYTHONPATH=/app/src CIDR_CHECK_BINARY=/usr/local/bin/cidr-check
EXPOSE 8000
CMD ["uvicorn", "netrag.api:app", "--host", "0.0.0.0", "--port", "8000"]
