"""Public C# semantics selected by stable native evidence identity."""

from .public_evidence import evidence_record, evidence_ref, read_evidence_bytes


def read_semantic_bytes(source_root, evidence_id):
    _, record = evidence_record(source_root, evidence_id)
    if record["format"] != "csharp-source":
        raise ValueError("C# semantic evidence required: " + evidence_id)
    return read_evidence_bytes(source_root, evidence_id)


def read_semantic_text(source_root, evidence_id):
    return read_semantic_bytes(source_root, evidence_id).decode("utf-8-sig")


def semantic_source_ref(source_root, evidence_id, symbol=""):
    _, record = evidence_record(source_root, evidence_id)
    if record["format"] != "csharp-source":
        raise ValueError("C# semantic evidence required: " + evidence_id)
    return evidence_ref(source_root, evidence_id, symbol)
