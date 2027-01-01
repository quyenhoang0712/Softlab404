"""
Phase 1: Terminal Knowledge Extraction.
Reads the actual Softlab TypeScript source files as the single source of truth
(public command registry, PIP command registry and room registry) so PIP's training
pipeline never invents non-existent Softlab commands.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "frontend"
OUT_PATH = Path(__file__).resolve().parent / "data" / "terminal_knowledge.json"


def main() -> None:
    # Load the same computed registries as the client, including aliases and groups.
    script = """
      const { build } = require('esbuild');
      (async () => {
        const { outputFiles } = await build({
          stdin: { contents: "export * from './src/shared/config/commandNames'; export * from './src/pip/commands/registry'; export { ROOM_REGISTRY } from './src/room3d/registry'", resolveDir: process.cwd() },
          bundle: true, write: false, format: 'esm',
        });
        const registry = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
        console.log(JSON.stringify([registry.TOP_LEVEL_COMMANDS, registry.PIP_SUBCOMMANDS, registry.commandRegistry.map(c => c.path),
          registry.ROOM_REGISTRY.map(({ id, code, slug, status }) => ({ id, code, slug, status }))]));
      })();
    """
    names, all_pip_subcommands, paths, rooms = json.loads(subprocess.check_output(
        ["node", "-e", script], cwd=WEB, text=True,
    ))
    public_commands = [name for name in names if name != "secret"]

    knowledge = {
        "schema_version": "1.0.0",
        "source_files": [
            "shared/commandNames.mjs",
            "shared/rooms.mjs",
            "frontend/src/pip/commands/registry.ts",
        ],
        "public_top_level_commands": public_commands,
        "pip_subcommands": all_pip_subcommands,
        "rooms": rooms,
        "valid_target_commands": sorted(
            set(
                public_commands + paths
                + [
                    "joinroom 01",
                    "joinroom workspace",
                    "cd workspace",
                    "enterroom 01",
                    "lang vi",
                    "lang en",
                    "pip focus stop",
                    *[f"pip {sub}" for sub in all_pip_subcommands],
                ]
            )
        ),
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(knowledge, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        f"[Phase 1] Extracted {len(public_commands)} top-level commands, "
        f"{len(all_pip_subcommands)} pip subcommands, {len(rooms)} rooms -> {OUT_PATH}"
    )


if __name__ == "__main__":
    main()
