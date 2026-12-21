# Contributing

Issues and pull requests are welcome. For a bug, include the command, package version, operating system, Python version and the smallest recording or reproduction you can share. Recordings and exported HTML can contain sensitive telemetry. Remove anything you cannot publish.

Use a recent version of [uv](https://docs.astral.sh/uv/) and Python 3.11 or newer.

```sh
uv sync --locked --all-extras
uv run --locked --all-extras ruff check .
uv run --locked --all-extras ruff format --check .
uv run --locked --all-extras pytest -q
```

For model, dataset and media changes, include the source, license, version, generation steps and results. Describe the assumptions behind a physical claim and check whether the conclusion changes when relevant numerical settings change. See [development](docs/development.md) and [method](docs/method.md).
