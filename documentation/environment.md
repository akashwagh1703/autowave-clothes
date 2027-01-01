# Environment Configuration

Never commit real secrets.

Required backend variables:

- `DB_CONNECTION=pgsql`
- `QUEUE_CONNECTION=database`
- `CACHE_STORE=database`
- `FILESYSTEM_DISK=s3`
- `AWS_ENDPOINT` pointing at MinIO
- `AWS_USE_PATH_STYLE_ENDPOINT=true`
- MinIO application key, not the root account, in production

Customer login uses Firebase Authentication. Save the Firebase web keys in Admin → Login settings.
