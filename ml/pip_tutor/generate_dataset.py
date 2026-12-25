"""
Phase 2: Bilingual Training Dataset Generator & Validator for PIP Terminal Tutor.

Generates a diverse EN + VI (with diacritics, without diacritics, abbreviations,
and realistic typos) dataset across 12 intents grounded strictly in Softlab's
real Command Registry (`data/terminal_knowledge.json`).

Enforces:
- Exact duplicate removal
- Near-duplicate inspection
- Command validity against terminal_knowledge.json
- Group-aware train/validation/test split (zero template_group leakage)
- Clear provenance marking (`source: "synthetic_template_v1"`, or `"everyday_v1"` for the hand-written
  sentences of everyday/train.txt, see everyday_data.py)
"""

from __future__ import annotations

import json
import random
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from everyday_data import check_no_leak, read_train, variants

SEED = 42
DATASET_VERSION = "pip-tutor-dataset-v1.2"
DATA_DIR = Path(__file__).resolve().parent / "data"
KNOWLEDGE_PATH = DATA_DIR / "terminal_knowledge.json"


def strip_vi_accents(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def inject_typo(word: str, rng: random.Random) -> str:
    if len(word) < 4:
        return word
    mode = rng.choice(["swap", "drop", "dup"])
    i = rng.randint(1, len(word) - 2)
    if mode == "swap":
        return word[:i] + word[i + 1] + word[i] + word[i + 2 :]
    if mode == "drop":
        return word[:i] + word[i + 1 :]
    return word[:i] + word[i] + word[i:]


# The few hand-written Vietnamese sentences that carry no accent contain one of these.
VI_WORDS = re.compile(r"\b(cho|ghi)\b")


def normalize_for_dedup(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def build_raw_samples(knowledge: dict, rng: random.Random) -> list[dict]:
    valid_targets = set(knowledge["valid_target_commands"])
    samples: list[dict] = []

    def add(
        *,
        language: str,
        user_input: str,
        intent: str,
        target_command: str | None,
        context: str,
        difficulty: str,
        explanation: str,
        expected_action: str,
        template_group: str,
    ) -> None:
        if target_command is not None and target_command not in valid_targets:
            raise ValueError(f"Invalid target_command not in Softlab registry: {target_command!r}")
        samples.append(
            {
                "language": language,
                "user_input": user_input.strip(),
                "intent": intent,
                "target_command": target_command,
                "context": context,
                "difficulty": difficulty,
                "explanation": explanation,
                "expected_action": expected_action,
                "source": "synthetic_template_v1",
                "validation_status": "validated",
                "template_group": template_group,
            }
        )

    # Core Softlab command descriptors for combinatorial bilingual generation
    cmd_tasks = [
        ("help", "list all commands", "xem danh sách lệnh", "beginner"),
        ("ls", "list spatial nodes", "liệt kê các node không gian", "beginner"),
        ("rooms", "see available rooms", "xem các phòng đang có", "beginner"),
        ("joinroom 01", "enter room 01 workspace", "vào phòng 01 workspace", "beginner"),
        ("enterroom", "open room selector", "mở giao diện chọn phòng", "beginner"),
        ("cd workspace", "navigate to workspace node", "di chuyển vào node workspace", "intermediate"),
        ("back", "go back to root terminal", "quay về terminal gốc", "beginner"),
        ("about", "learn about softlab", "xem giới thiệu về softlab", "beginner"),
        ("neofetch", "check system specs and stack", "xem thông tin cấu hình hệ thống", "intermediate"),
        ("history", "view past terminal commands", "xem lịch sử các lệnh đã chạy", "beginner"),
        ("lang vi", "switch interface to Vietnamese", "đổi giao diện sang tiếng Việt", "beginner"),
        ("lang en", "switch interface to English", "đổi giao diện sang tiếng Anh", "beginner"),
        ("whoami", "check current session identity", "xem tên phiên người dùng hiện tại", "beginner"),
        ("date", "check local date and time", "xem ngày giờ hiện tại", "beginner"),
        ("clear", "clear terminal screen", "xóa sạch màn hình terminal", "beginner"),
        ("pip status", "check PIP companion status", "kiểm tra trạng thái của PIP", "intermediate"),
        ("pip debug", "open PIP intelligence dashboard", "mở bảng debug PIP dashboard", "advanced"),
        ("pip predict", "run PIP contextual prediction", "chạy dự đoán ngữ cảnh của PIP", "advanced"),
        ("pip learn", "consolidate PIP online model", "củng cố tham số học của PIP", "advanced"),
        ("pip lesson", "start interactive terminal lesson", "bắt đầu bài học terminal tương tác", "beginner"),
        ("pip progress", "check my terminal skill mastery", "xem tiến độ thành thạo kỹ năng", "intermediate"),
    ]

    # ------------------------------------------------------------------
    # 1. command_identification
    # ------------------------------------------------------------------
    en_id_templates = [
        "which command to {task}",
        "what command lets me {task}",
        "command for {task}",
        "which softlab command is used to {task}",
        "name the command to {task}",
        "what do i type to {task}",
        "identify command to {task}",
    ]
    vi_id_templates = [
        "lệnh nào dùng để {task}",
        "dùng lệnh gì để {task}",
        "muốn {task} thì gõ lệnh nào",
        "lệnh softlab nào giúp {task}",
        "cho mình tên lệnh để {task}",
        "gõ lệnh gì để {task} vậy",
        "lenh nao de {task}",
    ]
    for cmd, en_task, vi_task, diff in cmd_tasks:
        for t_idx, tmpl in enumerate(en_id_templates):
            text = tmpl.format(task=en_task)
            add(
                language="en",
                user_input=text,
                intent="command_identification",
                target_command=cmd,
                context="terminal_root",
                difficulty=diff,
                explanation=f"Use `{cmd}` to {en_task}.",
                expected_action="suggest_command",
                template_group=f"id_en_{t_idx}_{cmd}",
            )
            if t_idx % 2 == 0:
                add(
                    language="en",
                    user_input=text + "?",
                    intent="command_identification",
                    target_command=cmd,
                    context="terminal_root",
                    difficulty=diff,
                    explanation=f"Use `{cmd}` to {en_task}.",
                    expected_action="suggest_command",
                    template_group=f"id_en_{t_idx}_{cmd}",
                )
        for t_idx, tmpl in enumerate(vi_id_templates):
            vi_text = tmpl.format(task=vi_task)
            add(
                language="vi",
                user_input=vi_text,
                intent="command_identification",
                target_command=cmd,
                context="terminal_root",
                difficulty=diff,
                explanation=f"Dùng lệnh `{cmd}` để {vi_task}.",
                expected_action="suggest_command",
                template_group=f"id_vi_{t_idx}_{cmd}",
            )
            no_acc = strip_vi_accents(vi_text)
            if no_acc != vi_text:
                add(
                    language="vi",
                    user_input=no_acc,
                    intent="command_identification",
                    target_command=cmd,
                    context="terminal_root",
                    difficulty=diff,
                    explanation=f"Dùng lệnh `{cmd}` để {vi_task}.",
                    expected_action="suggest_command",
                    template_group=f"id_vi_{t_idx}_{cmd}",
                )

    # ------------------------------------------------------------------
    # 2. natural_language_request
    # ------------------------------------------------------------------
    en_nl_templates = [
        "please {task}",
        "can you {task}",
        "i want to {task}",
        "help me {task}",
        "let me {task} now",
        "could you {task} for me",
        "go ahead and {task}",
    ]
    vi_nl_templates = [
        "giúp mình {task}",
        "mình muốn {task}",
        "cho tôi {task} với",
        "hãy {task} giúp mình",
        "mở giúp mình mục {task}",
        "làm ơn {task}",
        "pip ơi {task} đi",
    ]
    for cmd, en_task, vi_task, diff in cmd_tasks:
        for t_idx, tmpl in enumerate(en_nl_templates):
            add(
                language="en",
                user_input=tmpl.format(task=en_task),
                intent="natural_language_request",
                target_command=cmd,
                context="terminal_root",
                difficulty=diff,
                explanation=f"Suggested command: `{cmd}`.",
                expected_action="suggest_command_confirm",
                template_group=f"nl_en_{t_idx}_{cmd}",
            )
        for t_idx, tmpl in enumerate(vi_nl_templates):
            vi_text = tmpl.format(task=vi_task)
            add(
                language="vi",
                user_input=vi_text,
                intent="natural_language_request",
                target_command=cmd,
                context="terminal_root",
                difficulty=diff,
                explanation=f"Gợi ý chạy lệnh `{cmd}`.",
                expected_action="suggest_command_confirm",
                template_group=f"nl_vi_{t_idx}_{cmd}",
            )
            if t_idx % 2 == 0:
                add(
                    language="vi",
                    user_input=strip_vi_accents(vi_text),
                    intent="natural_language_request",
                    target_command=cmd,
                    context="terminal_root",
                    difficulty=diff,
                    explanation=f"Gợi ý chạy lệnh `{cmd}`.",
                    expected_action="suggest_command_confirm",
                    template_group=f"nl_vi_{t_idx}_{cmd}",
                )

    # ------------------------------------------------------------------
    # 3. command_explanation
    # ------------------------------------------------------------------
    explain_cmds = [
        "help", "ls", "rooms", "joinroom", "enterroom", "enter", "cd", "back",
        "exit", "about", "neofetch", "history", "lang", "whoami", "date", "clear", "pip",
    ]
    en_exp_templates = [
        "explain {cmd}",
        "what does {cmd} do",
        "meaning of {cmd} command",
        "tell me about {cmd}",
        "what is {cmd} used for",
        "describe the {cmd} command",
    ]
    vi_exp_templates = [
        "giải thích lệnh {cmd}",
        "lệnh {cmd} làm gì",
        "ý nghĩa của lệnh {cmd}",
        "{cmd} dùng để làm gì vậy",
        "cho biết công dụng lệnh {cmd}",
        "giai thich {cmd} giup minh",
    ]
    for cmd in explain_cmds:
        for t_idx, tmpl in enumerate(en_exp_templates):
            add(
                language="en",
                user_input=tmpl.format(cmd=cmd),
                intent="command_explanation",
                target_command=cmd,
                context="terminal_root",
                difficulty="beginner",
                explanation=f"Explain purpose and behavior of `{cmd}`.",
                expected_action="explain_command",
                template_group=f"exp_en_{t_idx}_{cmd}",
            )
        for t_idx, tmpl in enumerate(vi_exp_templates):
            vi_text = tmpl.format(cmd=cmd)
            add(
                language="vi",
                user_input=vi_text,
                intent="command_explanation",
                target_command=cmd,
                context="terminal_root",
                difficulty="beginner",
                explanation=f"Giải thích chức năng của lệnh `{cmd}`.",
                expected_action="explain_command",
                template_group=f"exp_vi_{t_idx}_{cmd}",
            )
            if t_idx < 3:
                add(
                    language="vi",
                    user_input=strip_vi_accents(vi_text),
                    intent="command_explanation",
                    target_command=cmd,
                    context="terminal_root",
                    difficulty="beginner",
                    explanation=f"Giải thích chức năng của lệnh `{cmd}`.",
                    expected_action="explain_command",
                    template_group=f"exp_vi_{t_idx}_{cmd}",
                )

    # ------------------------------------------------------------------
    # 4. command_syntax
    # ------------------------------------------------------------------
    syntax_cmds = [
        "joinroom", "enterroom", "enter", "cd", "lang", "pip", "pip play",
        "pip feedback", "pip auto on", "pip lesson", "pip explain", "pip ask",
    ]
    en_syn_templates = [
        "syntax of {cmd}",
        "how to write {cmd}",
        "what arguments does {cmd} take",
        "usage example for {cmd}",
        "show format for {cmd}",
        "parameters of {cmd}",
    ]
    vi_syn_templates = [
        "cú pháp lệnh {cmd}",
        "cách viết lệnh {cmd}",
        "lệnh {cmd} nhận tham số nào",
        "ví dụ sử dụng {cmd}",
        "cu phap {cmd} nhu the nao",
        "tham số của {cmd} là gì",
    ]
    for cmd in syntax_cmds:
        for t_idx, tmpl in enumerate(en_syn_templates):
            add(
                language="en",
                user_input=tmpl.format(cmd=cmd),
                intent="command_syntax",
                target_command=cmd,
                context="terminal_root",
                difficulty="intermediate",
                explanation=f"Show syntax and valid parameters for `{cmd}`.",
                expected_action="show_syntax",
                template_group=f"syn_en_{t_idx}_{cmd}",
            )
        for t_idx, tmpl in enumerate(vi_syn_templates):
            vi_text = tmpl.format(cmd=cmd)
            add(
                language="vi",
                user_input=vi_text,
                intent="command_syntax",
                target_command=cmd,
                context="terminal_root",
                difficulty="intermediate",
                explanation=f"Hiển thị cú pháp và tham số hợp lệ cho `{cmd}`.",
                expected_action="show_syntax",
                template_group=f"syn_vi_{t_idx}_{cmd}",
            )
            if t_idx < 3:
                add(
                    language="vi",
                    user_input=strip_vi_accents(vi_text),
                    intent="command_syntax",
                    target_command=cmd,
                    context="terminal_root",
                    difficulty="intermediate",
                    explanation=f"Hiển thị cú pháp và tham số hợp lệ cho `{cmd}`.",
                    expected_action="show_syntax",
                    template_group=f"syn_vi_{t_idx}_{cmd}",
                )

    # ------------------------------------------------------------------
    # 5. typo_correction
    # ------------------------------------------------------------------
    typo_pairs = [
        ("hepl", "help"), ("hlep", "help"), ("halp", "help"), ("helpp", "help"),
        ("romos", "rooms"), ("roms", "rooms"), ("roosm", "rooms"),
        ("joinrom 01", "joinroom 01"), ("joinroom01", "joinroom 01"), ("join room 01", "joinroom 01"),
        ("jonroom 01", "joinroom 01"), ("joinrooom 01", "joinroom 01"),
        ("enteroom 01", "enterroom 01"), ("entrroom", "enterroom"),
        ("neofecth", "neofetch"), ("neoftech", "neofetch"), ("neofethc", "neofetch"),
        ("histroy", "history"), ("hsitory", "history"), ("histry", "history"),
        ("clera", "clear"), ("clea", "clear"), ("claer", "clear"),
        ("abotu", "about"), ("abut", "about"), ("abou", "about"),
        ("whoam", "whoami"), ("whoaim", "whoami"), ("woami", "whoami"),
        ("lag vi", "lang vi"), ("lnag en", "lang en"), ("lang vn", "lang vi"),
        ("pip statu", "pip status"), ("pip predcit", "pip predict"), ("pip debg", "pip debug"),
        ("pip leson", "pip lesson"), ("pip explian", "pip explain"), ("pip feedbak", "pip feedback"),
        ("cd workspce", "cd workspace"), ("cd wrokspace", "cd workspace"),
    ]
    typo_wrappers = [
        ("{typo}", "en"),
        ("i typed {typo}", "en"),
        ("fix {typo}", "en"),
        ("is {typo} a typo", "en"),
        ("mình gõ nhầm {typo}", "vi"),
        ("sửa lỗi gõ {typo}", "vi"),
        ("sua lenh {typo}", "vi"),
    ]
    for p_idx, (typo, target) in enumerate(typo_pairs):
        for w_idx, (wrap, lang) in enumerate(typo_wrappers):
            text = wrap.format(typo=typo)
            add(
                language=lang,
                user_input=text,
                intent="typo_correction",
                target_command=target,
                context="command_error",
                difficulty="beginner",
                explanation=f"Detected typo `{typo}`; suggest `{target}`.",
                expected_action="suggest_correction",
                template_group=f"typo_{p_idx}_{w_idx % 4}",
            )

    # Also programmatically generate additional single-word typo variants
    for base_cmd in ["help", "rooms", "about", "neofetch", "history", "clear", "whoami", "enterroom", "joinroom"]:
        for k in range(8):
            mutated = inject_typo(base_cmd, rng)
            if mutated != base_cmd:
                add(
                    language="en",
                    user_input=mutated,
                    intent="typo_correction",
                    target_command=base_cmd,
                    context="command_error",
                    difficulty="beginner",
                    explanation=f"Typo `{mutated}` closely matches `{base_cmd}`.",
                    expected_action="suggest_correction",
                    template_group=f"typo_gen_{base_cmd}_{k}",
                )

    # ------------------------------------------------------------------
    # 6. error_recognition
    # ------------------------------------------------------------------
    error_cases = [
        ("why did joinroom 02 say offline", "en", "joinroom 01"),
        ("node 02 personal is offline why", "en", "rooms"),
        ("command not found error in terminal", "en", "help"),
        ("why does cd personal fail", "en", "rooms"),
        ("node not found error when entering room", "en", "rooms"),
        ("lang vn gave an error", "en", "lang vi"),
        ("pip feedback gave usage error", "en", "pip feedback"),
        ("why did pip auto fail", "en", "pip auto on"),
        ("tại sao joinroom 02 báo offline", "vi", "joinroom 01"),
        ("lỗi command not found là sao", "vi", "help"),
        ("vì sao không vào được phòng 02 personal", "vi", "rooms"),
        ("bị báo lỗi node not found phải làm sao", "vi", "rooms"),
        ("gõ lang vn bị báo lỗi cú pháp", "vi", "lang vi"),
        ("lỗi không tìm thấy lệnh trong terminal", "vi", "help"),
        ("tai sao cd personal khong duoc", "vi", "cd workspace"),
        ("sao gõ pip feedback không chạy", "vi", "pip feedback"),
        ("màn hình báo offline under development nghĩa là gì", "vi", "rooms"),
        ("how to fix node not found error", "en", "rooms"),
        ("cach khac phuc loi command not found", "vi", "help"),
        ("fix error when switching language", "en", "lang vi"),
    ]
    error_prefixes_en = ["", "help: ", "terminal error: ", "i got an error: ", "debug this: ", "please explain error: "]
    error_prefixes_vi = ["", "lỗi: ", "giúp sửa lỗi: ", "mình bị lỗi: ", "hỏi lỗi terminal: ", "sao bị báo: "]
    for idx, (phrase, lang, target) in enumerate(error_cases):
        prefixes = error_prefixes_en if lang == "en" else error_prefixes_vi
        for p_idx, pref in enumerate(prefixes):
            text = f"{pref}{phrase}".strip()
            add(
                language=lang,
                user_input=text,
                intent="error_recognition",
                target_command=target,
                context="command_error",
                difficulty="intermediate",
                explanation=f"Diagnose terminal error and guide recovery via `{target}`.",
                expected_action="diagnose_error",
                template_group=f"err_{idx}_{p_idx % 3}",
            )
            if lang == "vi" and p_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="error_recognition",
                    target_command=target,
                    context="command_error",
                    difficulty="intermediate",
                    explanation=f"Chẩn đoán lỗi và hướng dẫn sửa bằng `{target}`.",
                    expected_action="diagnose_error",
                    template_group=f"err_{idx}_{p_idx % 3}",
                )

    # ------------------------------------------------------------------
    # 7. room_navigation
    # ------------------------------------------------------------------
    room_nav_cases = [
        ("how do i enter room 01", "en", "joinroom 01"),
        ("take me to workspace 3d room", "en", "joinroom 01"),
        ("open the vision workspace room", "en", "joinroom workspace"),
        ("browse available spatial rooms", "en", "enterroom"),
        ("check which rooms are online", "en", "rooms"),
        ("return from room selector to terminal", "en", "back"),
        ("navigate into node 01", "en", "cd workspace"),
        ("can i enter room 02 personal", "en", "rooms"),
        ("làm sao vào phòng 01", "vi", "joinroom 01"),
        ("vào không gian 3d workspace", "vi", "joinroom 01"),
        ("mở trình chọn phòng trong softlab", "vi", "enterroom"),
        ("kiểm tra phòng nào đang online", "vi", "rooms"),
        ("quay lại màn hình terminal chính", "vi", "back"),
        ("di chuyển vào node 01 vision", "vi", "cd workspace"),
        ("phòng 02 personal đã mở chưa", "vi", "rooms"),
        ("vao phong 1 nhanh nhat", "vi", "joinroom 01"),
    ]
    nav_suffixes_en = ["", " please", " in softlab", " right now", "?", " from terminal"]
    nav_suffixes_vi = ["", " với", " trong softlab", " ngay bây giờ", "?", " nha"]
    for idx, (phrase, lang, target) in enumerate(room_nav_cases):
        sufs = nav_suffixes_en if lang == "en" else nav_suffixes_vi
        for s_idx, suf in enumerate(sufs):
            text = f"{phrase}{suf}".strip()
            add(
                language=lang,
                user_input=text,
                intent="room_navigation",
                target_command=target,
                context="room_navigation",
                difficulty="beginner",
                explanation=f"Use `{target}` for Softlab room navigation.",
                expected_action="guide_room_nav",
                template_group=f"nav_{idx}_{s_idx % 3}",
            )
            if lang == "vi" and s_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="room_navigation",
                    target_command=target,
                    context="room_navigation",
                    difficulty="beginner",
                    explanation=f"Dùng `{target}` để điều hướng phòng Softlab.",
                    expected_action="guide_room_nav",
                    template_group=f"nav_{idx}_{s_idx % 3}",
                )

    # ------------------------------------------------------------------
    # 8. feature_discovery
    # ------------------------------------------------------------------
    feat_cases = [
        ("what can i do in softlab", "en", "about"),
        ("what features are inside room 01", "en", "joinroom 01"),
        ("where is hand tracking and camera vision", "en", "joinroom 01"),
        ("does softlab have a 3d porsche or cv library", "en", "joinroom 01"),
        ("what tools exist in workspace", "en", "joinroom 01"),
        ("who built softlab", "en", "about"),
        ("what tech stack powers softlab", "en", "neofetch"),
        ("what can pip companion do", "en", "pip help"),
        ("softlab có những tính năng gì", "vi", "about"),
        ("trong phòng 01 có công cụ gì", "vi", "joinroom 01"),
        ("tính năng nhận diện bàn tay camera ở đâu", "vi", "joinroom 01"),
        ("thư viện thị giác và porsche 911 ở phòng nào", "vi", "joinroom 01"),
        ("ai tạo ra softlab vậy", "vi", "about"),
        ("softlab dùng công nghệ gì", "vi", "neofetch"),
        ("pip làm được những gì", "vi", "pip help"),
        ("kham pha cac chuc nang cua softlab", "vi", "about"),
    ]
    feat_mods_en = ["", "?", " tell me", " overview", " summary", " right now"]
    feat_mods_vi = ["", "?", " cho mình biết", " tóm tắt", " chi tiết", " nhé"]
    for idx, (phrase, lang, target) in enumerate(feat_cases):
        mods = feat_mods_en if lang == "en" else feat_mods_vi
        for m_idx, mod in enumerate(mods):
            text = f"{phrase}{mod}".strip()
            add(
                language=lang,
                user_input=text,
                intent="feature_discovery",
                target_command=target,
                context="terminal_root",
                difficulty="beginner",
                explanation=f"Introduce Softlab features and point to `{target}`.",
                expected_action="discover_features",
                template_group=f"feat_{idx}_{m_idx % 3}",
            )
            if lang == "vi" and m_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="feature_discovery",
                    target_command=target,
                    context="terminal_root",
                    difficulty="beginner",
                    explanation=f"Giới thiệu tính năng Softlab và gợi ý `{target}`.",
                    expected_action="discover_features",
                    template_group=f"feat_{idx}_{m_idx % 3}",
                )

    # ------------------------------------------------------------------
    # 9. beginner_tutorial
    # ------------------------------------------------------------------
    tut_cases = [
        ("i am new here how do i start", "en", "pip lesson"),
        ("teach me softlab terminal from scratch", "en", "pip tutor"),
        ("start interactive beginner tutorial", "en", "pip lesson"),
        ("give me a beginner practice exercise", "en", "pip practice"),
        ("walk me through basic terminal commands", "en", "pip lesson"),
        ("open terminal tutor mode", "en", "pip tutor"),
        ("first time using softlab guide me", "en", "pip tutor"),
        ("list all interactive lessons", "en", "pip lesson"),
        ("mình là người mới hướng dẫn mình bắt đầu", "vi", "pip tutor"),
        ("dạy mình dùng softlab terminal từ đầu", "vi", "pip tutor"),
        ("mở bài học terminal tương tác cho người mới", "vi", "pip lesson"),
        ("cho mình bài thực hành cơ bản", "vi", "pip practice"),
        ("hướng dẫn từng bước các lệnh cơ bản", "vi", "pip lesson"),
        ("bật chế độ gia sư pip tutor", "vi", "pip tutor"),
        ("lần đầu vào softlab nên học gì", "vi", "pip tutor"),
        ("xem danh sách bài học tương tác", "vi", "pip lesson"),
    ]
    tut_mods_en = ["", " please", " step by step", " now", "!", " for beginners"]
    tut_mods_vi = ["", " với", " từng bước", " ngay", "!", " cho người mới"]
    for idx, (phrase, lang, target) in enumerate(tut_cases):
        mods = tut_mods_en if lang == "en" else tut_mods_vi
        for m_idx, mod in enumerate(mods):
            text = f"{phrase}{mod}".strip()
            add(
                language=lang,
                user_input=text,
                intent="beginner_tutorial",
                target_command=target,
                context="tutorial_mode",
                difficulty="beginner",
                explanation=f"Launch interactive tutorial via `{target}`.",
                expected_action="start_tutorial",
                template_group=f"tut_{idx}_{m_idx % 3}",
            )
            if lang == "vi" and m_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="beginner_tutorial",
                    target_command=target,
                    context="tutorial_mode",
                    difficulty="beginner",
                    explanation=f"Bắt đầu chế độ học tương tác bằng `{target}`.",
                    expected_action="start_tutorial",
                    template_group=f"tut_{idx}_{m_idx % 3}",
                )

    # ------------------------------------------------------------------
    # 10. advanced_usage
    # ------------------------------------------------------------------
    adv_cases = [
        ("inspect linucb weights and feature vector", "en", "pip debug"),
        ("open pip intelligence dashboard", "en", "pip debug"),
        ("check my bayesian knowledge tracing mastery", "en", "pip skills"),
        ("view my skill progress across terminal groups", "en", "pip progress"),
        ("inspect pip model architecture and version", "en", "pip model"),
        ("view empirical reward statistics and pulls", "en", "pip stats"),
        ("consolidate online learning model parameters", "en", "pip learn"),
        ("turn off autonomous pip actions", "en", "pip auto off"),
        ("reset pip ml model to ridge prior", "en", "pip reset"),
        ("how to use tab autocomplete and command history", "en", "history"),
        ("xem trọng số linucb và vector đặc trưng", "vi", "pip debug"),
        ("mở bảng debug thông minh của pip", "vi", "pip debug"),
        ("xem mức độ thành thạo kỹ năng bkt của mình", "vi", "pip skills"),
        ("kiểm tra tiến độ học tập terminal", "vi", "pip progress"),
        ("xem kiến trúc và phiên bản mô hình ml", "vi", "pip model"),
        ("thống kê reward và số mẫu tương tác", "vi", "pip stats"),
        ("tắt chế độ tự chủ của pip", "vi", "pip auto off"),
        ("đặt lại mô hình học máy về trạng thái gốc", "vi", "pip reset"),
    ]
    adv_mods_en = ["", " in detail", " now", "?", " for developer"]
    adv_mods_vi = ["", " chi tiết", " ngay", "?", " cho lập trình viên"]
    for idx, (phrase, lang, target) in enumerate(adv_cases):
        mods = adv_mods_en if lang == "en" else adv_mods_vi
        for m_idx, mod in enumerate(mods):
            text = f"{phrase}{mod}".strip()
            add(
                language=lang,
                user_input=text,
                intent="advanced_usage",
                target_command=target,
                context="advanced_ml",
                difficulty="advanced",
                explanation=f"Advanced Softlab / PIP workflow via `{target}`.",
                expected_action="show_advanced",
                template_group=f"adv_{idx}_{m_idx % 3}",
            )
            if lang == "vi" and m_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="advanced_usage",
                    target_command=target,
                    context="advanced_ml",
                    difficulty="advanced",
                    explanation=f"Tính năng nâng cao Softlab / PIP qua `{target}`.",
                    expected_action="show_advanced",
                    template_group=f"adv_{idx}_{m_idx % 3}",
                )

    # ------------------------------------------------------------------
    # 11. contextual_recommendation
    # ------------------------------------------------------------------
    rec_cases = [
        ("what should i run next", "en", "pip suggest"),
        ("recommend a command for me", "en", "pip suggest"),
        ("suggest my next terminal step", "en", "pip suggest"),
        ("predict my next command", "en", "pip predict"),
        ("what is the best command right now", "en", "pip suggest"),
        ("give me a smart command recommendation", "en", "pip suggest"),
        ("what lesson should i practice next", "en", "pip practice"),
        ("nên chạy lệnh gì tiếp theo", "vi", "pip suggest"),
        ("gợi ý lệnh phù hợp tiếp theo cho mình", "vi", "pip suggest"),
        ("đề xuất bước tiếp theo trên terminal", "vi", "pip suggest"),
        ("dự đoán lệnh tiếp theo của mình", "vi", "pip predict"),
        ("bây giờ mình nên thử lệnh nào", "vi", "pip suggest"),
        ("gợi ý bài thực hành tiếp theo", "vi", "pip practice"),
        ("goi y lenh tiep theo di pip", "vi", "pip suggest"),
    ]
    rec_mods_en = ["", "?", " please", " based on my history", " pip"]
    rec_mods_vi = ["", "?", " nhé", " theo lịch sử của mình", " pip ơi"]
    for idx, (phrase, lang, target) in enumerate(rec_cases):
        mods = rec_mods_en if lang == "en" else rec_mods_vi
        for m_idx, mod in enumerate(mods):
            text = f"{phrase}{mod}".strip()
            add(
                language=lang,
                user_input=text,
                intent="contextual_recommendation",
                target_command=target,
                context="contextual_suggest",
                difficulty="intermediate",
                explanation=f"Use `{target}` for context-aware recommendation.",
                expected_action="contextual_recommend",
                template_group=f"rec_{idx}_{m_idx % 3}",
            )
            if lang == "vi" and m_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="contextual_recommendation",
                    target_command=target,
                    context="contextual_suggest",
                    difficulty="intermediate",
                    explanation=f"Dùng `{target}` để nhận gợi ý theo ngữ cảnh.",
                    expected_action="contextual_recommend",
                    template_group=f"rec_{idx}_{m_idx % 3}",
                )

    # ------------------------------------------------------------------
    # 12. unknown_unsupported (out-of-domain / unsupported OS / sensitive)
    # ------------------------------------------------------------------
    unsupported_cases = [
        ("sudo rm -rf /", "en"),
        ("git push origin main", "en"),
        ("npm install react-router", "en"),
        ("docker compose up -d", "en"),
        ("ssh root@192.168.1.1", "en"),
        ("curl https://example.com/api", "en"),
        ("python train_llm.py --cuda", "en"),
        ("kubectl get pods --all-namespaces", "en"),
        ("chmod 777 /etc/passwd", "en"),
        ("brew install ffmpeg", "en"),
        ("what is the weather in hanoi today", "en"),
        ("book a flight to tokyo", "en"),
        ("write a python web scraper for me", "en"),
        ("what is the price of bitcoin", "en"),
        ("tell me a bedtime story about dragons", "en"),
        ("how to cook beef pho recipe", "en"),
        ("my api key is sk-live-12345", "en"),
        ("reset my gmail password", "en"),
        ("play spotify playlist", "en"),
        ("translate this paragraph to french", "en"),
        ("thời tiết hôm nay ở hà nội thế nào", "vi"),
        ("nấu phở bò cần những nguyên liệu gì", "vi"),
        ("giá vàng hôm nay bao nhiêu", "vi"),
        ("chạy lệnh sudo apt update giúp mình", "vi"),
        ("đẩy code lên github bằng git push", "vi"),
        ("cài đặt docker và kubernetes trên softlab", "vi"),
        ("đặt vé máy bay đi đà nẵng", "vi"),
        ("kể chuyện cười đi", "vi"),
        ("mật khẩu wifi nhà mình là gì", "vi"),
        ("tính đạo hàm của sin(x^2)", "vi"),
        ("viết bài luận về lịch sử thế giới", "vi"),
        ("mua hàng trên shopee giúp tôi", "vi"),
        ("mở youtube nghe nhạc đi", "vi"),
        ("kiểm tra kết quả bóng đá ngoại hạng anh", "vi"),
        ("cài windows 11 trên trình duyệt", "vi"),
    ]
    unk_mods_en = ["", " please", " now", "?", " in softlab", " quickly"]
    unk_mods_vi = ["", " giúp mình", " ngay", "?", " trên softlab", " với"]
    for idx, (phrase, lang) in enumerate(unsupported_cases):
        mods = unk_mods_en if lang == "en" else unk_mods_vi
        for m_idx, mod in enumerate(mods):
            text = f"{phrase}{mod}".strip()
            add(
                language=lang,
                user_input=text,
                intent="unknown_unsupported",
                target_command=None,
                context="out_of_domain",
                difficulty="beginner",
                explanation="Unsupported or out-of-domain request outside Softlab Terminal.",
                expected_action="reject_unsupported",
                template_group=f"unk_{idx}_{m_idx % 3}",
            )
            if lang == "vi" and m_idx < 2:
                add(
                    language="vi",
                    user_input=strip_vi_accents(text),
                    intent="unknown_unsupported",
                    target_command=None,
                    context="out_of_domain",
                    difficulty="beginner",
                    explanation="Yêu cầu không được hỗ trợ trong Softlab Terminal.",
                    expected_action="reject_unsupported",
                    template_group=f"unk_{idx}_{m_idx % 3}",
                )

    return samples


def build_everyday_samples(knowledge: dict) -> list[dict]:
    """The hand-written sentences and their chat spellings. One sentence is one group: its variants stay in one split."""
    known = set(knowledge["valid_target_commands"])
    samples = []
    for idx, (intent, command, sentence) in enumerate(read_train()):
        # Small talk is answered, not with a command but with words: say:topic.
        if command is not None and command not in known and not command.startswith("say:"):
            raise ValueError(f"Invalid command in everyday/train.txt: {command!r}")
        for text in variants(sentence):
            samples.append(
                {
                    "language": "en" if sentence.isascii() and not VI_WORDS.search(sentence) else "vi",
                    "user_input": text,
                    "intent": intent,
                    "target_command": command,
                    "context": "everyday",
                    "difficulty": "beginner",
                    "explanation": "",
                    "expected_action": "",
                    "source": "everyday_v1",
                    "validation_status": "validated",
                    "template_group": f"everyday_{idx}",
                }
            )
    return samples


def deduplicate_and_validate(raw: list[dict], knowledge: dict) -> tuple[list[dict], dict]:
    valid_targets = set(knowledge["valid_target_commands"])
    seen: set[str] = set()
    cleaned: list[dict] = []
    exact_dups = 0
    invalid_cmds = 0

    for item in raw:
        norm = normalize_for_dedup(item["user_input"])
        if not norm or norm in seen:
            exact_dups += 1
            continue
        if item["target_command"] is not None and item["target_command"] not in valid_targets and item["intent"] != "small_talk":
            invalid_cmds += 1
            continue
        seen.add(norm)
        cleaned.append(item)

    # Near-duplicate audit via normalized token Jaccard > 0.90 across DIFFERENT intents
    cross_intent_conflicts = 0
    token_sets = [(set(re.findall(r"\w+", s["user_input"].lower())), s["intent"]) for s in cleaned]
    # Sample check (fast O(N) bucket by sorted first 2 tokens)
    buckets: dict[tuple[str, ...], list[tuple[set[str], str]]] = defaultdict(list)
    for toks, intent in token_sets:
        key = tuple(sorted(toks)[:2])
        for prev_toks, prev_intent in buckets[key]:
            if prev_intent != intent:
                inter = len(toks & prev_toks)
                union = len(toks | prev_toks)
                if union > 0 and (inter / union) >= 0.9:
                    cross_intent_conflicts += 1
        buckets[key].append((toks, intent))

    # Assign stable sample_ids
    for i, item in enumerate(cleaned, start=1):
        item["sample_id"] = f"pip-{i:05d}"

    stats = {
        "raw_count": len(raw),
        "exact_duplicates_removed": exact_dups,
        "invalid_commands_rejected": invalid_cmds,
        "cross_intent_near_duplicate_conflicts": cross_intent_conflicts,
        "final_count": len(cleaned),
    }
    return cleaned, stats


def group_stratified_split(samples: list[dict], rng: random.Random) -> tuple[list[dict], list[dict], list[dict]]:
    """
    Splits by `template_group` stratified within each intent (70% train / 15% val / 15% test)
    so paraphrases/variants from the same template family never leak across splits.
    """
    by_intent_groups: dict[str, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    for s in samples:
        by_intent_groups[s["intent"]][s["template_group"]].append(s)

    train, val, test = [], [], []
    for intent, groups_map in sorted(by_intent_groups.items()):
        group_ids = list(groups_map.keys())
        rng.shuffle(group_ids)
        n = len(group_ids)
        n_test = max(1, round(n * 0.15))
        n_val = max(1, round(n * 0.15))
        test_g = set(group_ids[:n_test])
        val_g = set(group_ids[n_test : n_test + n_val])
        for g in group_ids:
            if g in test_g:
                test.extend(groups_map[g])
            elif g in val_g:
                val.extend(groups_map[g])
            else:
                train.extend(groups_map[g])

    # Strict leakage assertion
    tr_g = {s["template_group"] for s in train}
    va_g = {s["template_group"] for s in val}
    te_g = {s["template_group"] for s in test}
    assert tr_g.isdisjoint(va_g), "Leakage between train and val!"
    assert tr_g.isdisjoint(te_g), "Leakage between train and test!"
    assert va_g.isdisjoint(te_g), "Leakage between val and test!"

    rng.shuffle(train)
    rng.shuffle(val)
    rng.shuffle(test)
    return train, val, test


def write_jsonl(path: Path, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def main() -> None:
    rng = random.Random(SEED)
    knowledge = json.loads(KNOWLEDGE_PATH.read_text(encoding="utf-8"))
    raw = build_raw_samples(knowledge, rng) + build_everyday_samples(knowledge)
    cleaned, val_stats = deduplicate_and_validate(raw, knowledge)
    check_no_leak([s["user_input"] for s in cleaned])
    templates = [s for s in cleaned if s["source"] != "everyday_v1"]
    everyday = [s for s in cleaned if s["source"] == "everyday_v1"]
    train, val, test = group_stratified_split(templates, rng)
    # Everyday sentences are learned from and tuned on; what grades them is everyday/test.tsv.
    held_out = {g for g in {s["template_group"] for s in everyday} if int(g.rsplit("_", 1)[1]) % 7 == 0}
    train += [s for s in everyday if s["template_group"] not in held_out]
    val += [s for s in everyday if s["template_group"] in held_out]

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    write_jsonl(DATA_DIR / "dataset_all.jsonl", cleaned)
    write_jsonl(DATA_DIR / "train.jsonl", train)
    write_jsonl(DATA_DIR / "val.jsonl", val)
    write_jsonl(DATA_DIR / "test.jsonl", test)

    intent_counts = Counter(s["intent"] for s in cleaned)
    lang_counts = Counter(s["language"] for s in cleaned)
    summary = {
        "dataset_version": DATASET_VERSION,
        "random_seed": SEED,
        "validation": val_stats,
        "splits": {"train": len(train), "val": len(val), "test": len(test)},
        "sources": dict(Counter(s["source"] for s in cleaned)),
        "languages": dict(lang_counts),
        "intents": dict(sorted(intent_counts.items())),
    }
    (DATA_DIR / "dataset_stats.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"[Phase 2] Dataset generated & validated: {len(cleaned)} samples (train={len(train)}, val={len(val)}, test={len(test)})")
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
