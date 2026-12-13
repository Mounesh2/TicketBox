from django.core.cache import cache
import pytest


@pytest.fixture(autouse=True)
def _clear_cache_between_tests():
    """Keep DRF throttle counters isolated between test cases."""
    cache.clear()
    yield
    cache.clear()
