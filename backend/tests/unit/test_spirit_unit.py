import time

from backend.api.routes import analyze


def test_sanitize_spirit_text_trims_and_limits():
    raw = "   hello   world   " + ("x" * 2000)
    cleaned = analyze._sanitize_spirit_text(raw)
    assert cleaned.startswith("hello world")
    assert len(cleaned) <= 1200


def test_spirit_cache_key_is_stable():
    k1 = analyze._spirit_cache_key("Niacinamide", "sensitive", "ru")
    k2 = analyze._spirit_cache_key("Niacinamide", "sensitive", "ru")
    assert k1 == k2
    assert len(k1) == 64


def test_fallback_niacinamide_contains_required_sections():
    result = analyze._spirit_fallback("Что такое ниацинамид?", "sensitive", "ru")
    answer = result["answer"]
    assert "Действие" in answer
    assert "Показания" in answer
    assert "Противопоказания" in answer
    assert "Совместимость" in answer
    assert "Концентрации" in answer
    assert "Альтернативы" in answer


def test_cache_ttl_write_and_read():
    key = analyze._spirit_cache_key("tmp", "normal", "ru")
    payload = {"answer": "ok", "cached": False, "source": "fallback"}
    now = time.time()
    analyze._SPIRIT_CACHE_FALLBACK[key] = (now + 1.0, payload)
    assert key in analyze._SPIRIT_CACHE_FALLBACK
    expires_at, data = analyze._SPIRIT_CACHE_FALLBACK[key]
    assert expires_at > now
    assert data["answer"] == "ok"
