from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_landing_archie_section_and_navigation_are_in_the_requested_order():
    source = (ROOT / "src/components/landing-page.tsx").read_text(encoding="utf-8")
    header = (ROOT / "src/components/site-header.tsx").read_text(encoding="utf-8")

    section_ids = ['id="how"', 'id="archie"', 'id="program"', 'id="mentor"', 'id="register"']
    section_positions = [source.index(section_id) for section_id in section_ids]
    assert section_positions == sorted(section_positions)

    archie_start = source.index('<section id="archie"')
    program_start = source.index('<section id="program"', archie_start)
    archie_section = source[archie_start:program_start]
    assert "ИИ-ПОМОЩНИК" in archie_section
    assert "«Арчи»" in archie_section
    assert "Твой ИИ-помощник всегда рядом во время обучения." in archie_section
    assert "простыми словами и ответит на вопросы по теме урока." in archie_section
    assert "Объясняет материал простыми словами" in archie_section
    assert "Отвечает на вопросы по теме урока" in archie_section
    assert "Помогает разобраться, если что-то непонятно" in archie_section
    assert "Доступен прямо во время обучения" in archie_section
    assert 'archiePortrait from "@/assets/archie-study-transparent.webp"' in source
    assert (ROOT / "src/assets/archie-study-transparent.webp").is_file()
    assert 'src="/images/holiday-garland-transparent.webp"' in (
        ROOT / "src/components/holiday-garland.tsx"
    ).read_text(encoding="utf-8")
    assert "h-[220px] w-[220px] overflow-hidden rounded-3xl md:h-[280px] md:w-[280px]" in archie_section
    assert "h-full w-full object-contain" in archie_section
    assert "text-lg leading-relaxed text-muted-foreground" in archie_section

    navigation_labels = [
        header.index(">\n                Что внутри"),
        header.index(">\n                Арчи"),
        header.index(">\n                Маршрут обучения"),
        header.index(">\n                Наставник"),
    ]
    assert navigation_labels == sorted(navigation_labels)
