from django.core.cache import cache
import pytest


@pytest.fixture(autouse=True)
def _clear_cache_between_tests(settings):
    """Keep DRF throttle counters isolated and Cloudinary disabled by default in offline tests."""
    settings.CLOUDINARY_ENABLED = False
    cache.clear()
    yield
    cache.clear()
