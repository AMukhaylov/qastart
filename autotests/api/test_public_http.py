import pytest


@pytest.mark.parametrize(
    "path",
    ["/", "/auth", "/admin/login", "/privacy", "/offer", "/contacts", "/dashboard", "/lessons/1", "/lessons/14", "/admin/students"],
)
def test_application_pages_are_available(http, settings, path):
    response = http.get(settings.url(path), timeout=20)

    assert response.status_code == 200, f"{path} returned {response.status_code}"
    assert "<html" in response.text.lower()


@pytest.mark.parametrize("path", ["/auth/callback", "/invite/expired-token"])
def test_removed_public_registration_routes_are_unavailable(http, settings, path):
    response = http.get(settings.url(path), timeout=20)

    assert response.status_code == 404


def test_supabase_proxy_does_not_fail_with_gateway_error(http, settings):
    response = http.get(settings.url("/supabase/rest/v1/"), timeout=20)

    assert response.status_code < 500


def test_production_security_headers(http, settings):
    if not settings.is_production:
        pytest.skip("Security headers are configured by the production Nginx layer.")

    response = http.get(settings.url("/"), timeout=20)
    headers = {name.lower(): value for name, value in response.headers.items()}

    assert headers.get("x-content-type-options") == "nosniff"
    assert "max-age=" in headers.get("strict-transport-security", "")
    assert "content-security-policy" in headers
    assert headers.get("cross-origin-opener-policy") == "same-origin"
    assert headers.get("cross-origin-resource-policy") == "same-origin"


def test_production_compresses_html_for_faster_page_loads(http, settings):
    if not settings.is_production:
        pytest.skip("Compression is provided by the production reverse proxy.")

    response = http.get(
        settings.url("/auth"),
        headers={"Accept-Encoding": "gzip"},
        timeout=20,
    )

    assert response.status_code == 200
    assert "gzip" in response.headers.get("content-encoding", "").lower()


def test_avatar_endpoint_requires_authentication(http, settings):
    response = http.get(settings.url("/api/avatar?userId=00000000-0000-0000-0000-000000000000"), timeout=20)

    assert response.status_code == 401


def test_avatar_upload_requires_authentication(http, settings):
    response = http.post(
        settings.url("/api/avatar"),
        json={"presetId": "avatar-1"},
        timeout=20,
    )

    assert response.status_code == 401


@pytest.mark.parametrize(
    "path,media_type,signature",
    [
        ("/favicon.png?v=12", "image/png", b"\x89PNG\r\n\x1a\n"),
        ("/images/holiday-garland-transparent.webp", "image/webp", b"RIFF"),
        *[
            (f"/images/register-benefits/{name}.webp", "image/webp", b"RIFF")
            for name in (
                "archie-assistant",
                "certificate",
                "consultations",
                "homework-review",
                "lessons",
                "mentor",
                "practice-lab",
                "roadmap",
            )
        ],
    ],
)
def test_public_brand_and_landing_images_load_as_valid_image_files(http, settings, path, media_type, signature):
    response = http.get(settings.url(path), timeout=20)

    assert response.status_code == 200
    assert response.headers.get("content-type", "").lower().startswith(media_type)
    assert response.content.startswith(signature)
    if media_type == "image/webp":
        assert response.content[8:12] == b"WEBP"
