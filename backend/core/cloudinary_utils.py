from pathlib import Path
from uuid import uuid4

import cloudinary
import cloudinary.uploader
from django.conf import settings
from django.core.files.storage import FileSystemStorage


def is_cloudinary_configured() -> bool:
    """Return True when Cloudinary credentials are enabled and populated."""
    return bool(
        getattr(settings, 'CLOUDINARY_ENABLED', False)
        and getattr(settings, 'CLOUDINARY_CLOUD_NAME', '')
        and getattr(settings, 'CLOUDINARY_API_KEY', '')
        and getattr(settings, 'CLOUDINARY_API_SECRET', '')
    )


def upload_file_to_cloudinary(file_obj, *, folder: str, resource_type: str = 'image') -> str:
    """Upload a Django UploadedFile to Cloudinary and return its HTTPS secure_url."""
    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME,
        api_key=settings.CLOUDINARY_API_KEY,
        api_secret=settings.CLOUDINARY_API_SECRET,
        secure=True,
    )
    if hasattr(file_obj, 'seek'):
        file_obj.seek(0)

    result = cloudinary.uploader.upload(
        file_obj,
        folder=folder,
        resource_type=resource_type,
        use_filename=True,
        unique_filename=True,
    )
    secure_url = (result or {}).get('secure_url') or (result or {}).get('url')
    if not secure_url:
        raise RuntimeError('Cloudinary upload completed without returning a media URL.')
    return secure_url


def save_video_locally(file_obj) -> str:
    """Fallback local media storage for video uploads when Cloudinary is not configured."""
    storage = FileSystemStorage(
        location=Path(settings.MEDIA_ROOT) / 'events' / 'videos',
        base_url=f"{settings.MEDIA_URL.rstrip('/')}/events/videos/",
    )
    ext = Path(getattr(file_obj, 'name', '') or '').suffix.lower() or '.mp4'
    filename = f'{uuid4().hex}{ext}'
    saved_name = storage.save(filename, file_obj)
    return storage.url(saved_name)
