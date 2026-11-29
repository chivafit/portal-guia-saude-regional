"""Assemble the verified canonical chain without editing Git or contacting Supabase."""
import argparse
import csv
import hashlib
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("historical_sql", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--through", help="Última versão incluída, para isolar uma janela de migrations.")
    args = parser.parse_args()
    ledger = ROOT / "docs/etapa10/ledger-historico.tsv"
    with ledger.open() as stream:
        rows = list(csv.DictReader(stream, delimiter="\t"))
    versions = [row["remote_version"] for row in rows]
    if len(versions) != 30 or sorted(set(versions)) != versions:
        parser.error("Esperadas 30 versões históricas únicas e ordenadas.")
    verified = []
    for row in rows:
        source = args.historical_sql / f'{row["remote_version"]}_{row["name"]}.sql'
        if hashlib.sha256(source.read_bytes()).hexdigest() != row["remote_sha256"]:
            parser.error(f"SHA-256 divergente: {source.name}")
        verified.append(source)
    aliases = {row["git_version"]: row["git_sha256"] for row in rows if row["git_version"] != "-"}
    current = sorted((ROOT / "supabase/migrations").glob("*.sql"))
    current_versions = [source.name.split("_", 1)[0] for source in current]
    if len(set(current_versions)) != len(current_versions):
        parser.error("O Git contém arquivos com versões duplicadas.")
    for source in current:
        version = source.name.split("_", 1)[0]
        if version in aliases:
            if hashlib.sha256(source.read_bytes()).hexdigest() != aliases[version]:
                parser.error(f"Versão alternativa modificada: {source.name}")
            continue
        if version <= versions[-1]:
            parser.error(f"Migration nova fora de ordem: {source.name}")
        verified.append(source)
    if args.through:
        retained_versions = {source.name.split("_", 1)[0] for source in verified}
        if args.through not in retained_versions or args.through < versions[-1]:
            parser.error("Versão final deve estar na cadeia e preservar o histórico completo.")
        verified = [source for source in verified if source.name.split("_", 1)[0] <= args.through]
    args.destination.mkdir(mode=0o700, parents=False, exist_ok=False)
    for source in verified:
        shutil.copyfile(source, args.destination / source.name)
    print(f"{len(verified)} migrations preparadas em {args.destination}")


if __name__ == "__main__":
    main()
