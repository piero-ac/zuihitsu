"""Sudachi analysis shared by Vocab Item and Grammar Point detection."""

import threading
from functools import cache

from sudachipy import Dictionary, SplitMode


@cache
def _dictionary() -> Dictionary:
    return Dictionary(dict="core")


_local = threading.local()


def tokenizer():
    """A split-mode C tokenizer for this thread (Sudachi tokenizers aren't thread-safe)."""
    if not hasattr(_local, "tokenizer"):
        _local.tokenizer = _dictionary().tokenizer(mode=SplitMode.C)
    return _local.tokenizer
