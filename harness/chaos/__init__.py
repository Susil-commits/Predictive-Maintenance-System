"""
Chaos & Resilience Fault-Injection Harness Suite for PMS.
"""

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from .chaos_runner import ChaosHarnessRunner

__all__ = ["ChaosHarnessRunner"]


def __getattr__(name: str) -> Any:
    if name == "ChaosHarnessRunner":
        from .chaos_runner import ChaosHarnessRunner

        return ChaosHarnessRunner
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
