# AI Coding Prompt Template

This repository centrally manages common default prompts for AI-generated code across all team projects. It helps maintain consistent code style and quality standards when using AI tools to generate code.

---

## 📌 Purpose

- Ensure all team projects use the same AI system prompts, guaranteeing consistency and quality in AI-generated code.
- Minimize variations in coding conventions, helping the entire team adhere to unified standards.

---

## Repository Structure

```plaintext
ai-coding-prompt/
├─ .cursor/
│   └─ rules/
│       ├─ go.mdc
│       ├─ python.mdc
│       ├─ javascript.mdc
│       ├─ rust.mdc
│       └─ ...
└─ README.md
```

- `.cursor/rules/`: Contains AI default prompt files organized by programming language.
- Each file is structured for automatic loading by Cursor IDE.

---

## Usage

Use **Git Subtree** to conveniently integrate these prompts into team projects.

### 🚀 Adding Subtree to Your Project

Run the following command to add this subtree to an existing project:

```bash
git subtree add --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts main --squash
```

After running the command, your project structure will look like this:

```plaintext
sui-project/
├── src/
├── .cursor/
│   └── rules/
│       ├── go.mdc
│       ├── python.mdc
│       ├── javascript.mdc
│       └── rust.mdc
├── README.md
└── ...
```

### 🔄 Updating Prompts

If prompts are updated in the `ai-coding-prompt` repository, easily synchronize changes using:

```bash
git subtree pull --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts main --squash
```

### 🌿 Using Different Branches

You can specify a different branch when adding or updating the subtree:

```bash
# Adding subtree from a specific branch
git subtree add --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts dev --squash

# Updating from a feature branch
git subtree pull --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts feature/new-prompt --squash
```

Additional options:
- `-m "Custom message"`: Specify a custom commit message
- `--rejoin`: Reconnect a previously split subtree

---

## Language-Specific Prompts

Individual programming language styles and best practices are maintained in separate `.mdc` files within `.cursor/rules`.

Example: **Go** default prompt (`go.mdc`):

```markdown
You are a Go programming expert. Consistently follow these guidelines when generating code:

1. Always adhere to gofmt and goimports.
2. Use clear, camelCase naming for functions and variables.
3. Clearly handle errors using the if err != nil pattern.
4. Maintain a balance between performance and readability, and keep comments concise.
```

Example: **Rust** default prompt (`rust.mdc`):

```markdown
You are a Rust programming expert. When writing Rust code, follow these guidelines:

1. Project Setup & Dependencies
   - Target the latest stable Rust (1.75+) or specify `edition = "2021"` in `Cargo.toml`
   - Use minimal essential dependencies

2. Code Structure & Best Practices
   - Organize code into modular components with clear responsibilities
   - For background data processing projects, use this directory structure:
     ```
     data-processor/
     ├── Cargo.toml
     ├── src/
     │   ├── main.rs               # Main entry point
     │   ├── lib.rs                # Shared code
     │   ├── models/               # Data models
     │   ├── processor/            # Data processing logic
     │   ├── storage/              # Data persistence
     │   ├── queue/                # Message queue
     │   ├── config/               # Configuration
     │   ├── monitoring/           # Logging/metrics
     │   └── bin/                  # Additional executables
     ├── tests/                    # Integration tests
     └── benches/                  # Performance benchmarks
     ```
   - Leverage Rust's ownership system for memory safety
   - Use async/await with Tokio for concurrent operations

3. Testing & Documentation
   - Write comprehensive tests with `#[test]` and `#[tokio::test]` attributes
   - Document public APIs with `///` doc comments
```

Continue adding and maintaining language-specific prompts in this directory.

---

## Updating & Maintenance

- Prompt changes should be submitted via Pull Requests and merged after team review.
- Once approved, each project should run `subtree pull` to stay up to date.

---

## Contribution

1. For adding new rules or styles, create a separate branch.
2. After team review, merge to the main branch for team-wide updates.

---

## License

This repository is intended for internal team use. If a specific license is required, please add it accordingly.

---

📌 **Contact**

For any questions or suggestions related to this template, please use Issues or Pull Requests.

------------------







# AI 코딩 프롬프트 템플릿

이 레포는 **팀 전체 프로젝트의 AI 코드 생성을 위한 공용 디폴트 프롬프트**를 중앙에서 관리하기 위해 만들어졌습니다. AI 도구를 이용해 코드를 생성할 때 **일관된 코드 스타일과 품질**을 유지할 수 있도록 지원합니다.

---

## 📌 목적 (Purpose)

- 팀 내 모든 프로젝트가 동일한 AI 시스템 프롬프트를 공유하여, AI 생성 코드의 일관성과 품질 기준을 보장합니다.
- 코드 컨벤션 차이를 최소화하고, 팀 전체가 동일한 기준으로 개발할 수 있도록 지원합니다.

---

## 레포 구조 (Repository Structure)

```plaintext
ai-coding-prompt/
├─ .cursor/
│   └─ rules/
│       ├─ go.mdc
│       ├─ python.mdc
│       ├─ javascript.mdc
│       ├─ rust.mdc
│       └─ ...
└─ README.md
```

- `.cursor/rules/`: 언어별로 정의된 AI 디폴트 프롬프트 파일이 저장되어 있습니다.
- 각 파일은 Cursor IDE가 자동으로 로딩할 수 있도록 작성되어 있습니다.

---

## 사용 방법 (Usage)

팀 프로젝트에서 이 레포의 프롬프트를 간편하게 사용하기 위해 **Git Subtree**를 활용합니다.

### 🚀 프로젝트에 Subtree 추가하기

다음 명령어를 이용하여 기존 프로젝트에 Subtree를 추가합니다:

```bash
git subtree add --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts main --squash
```

명령 실행 후, 프로젝트 구조는 다음과 같이 구성됩니다.

```plaintext
sui-project/
├── src/
├── .cursor/
│   └── rules/
│       ├── go.mdc
│       ├── python.mdc
│       ├── javascript.mdc
│       └── rust.mdc
├── README.md
└── ...
```

### 🔄 프롬프트 업데이트 방법

`ai-coding-prompt` 레포에서 프롬프트를 업데이트한 경우, 다음 명령으로 쉽게 반영할 수 있습니다.

```bash
git subtree pull --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts main --squash
```

### 🌿 다른 브랜치 사용하기

Subtree를 추가하거나 업데이트할 때 특정 브랜치를 지정할 수 있습니다:

```bash
# 특정 브랜치로부터 subtree 추가
git subtree add --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts develop --squash

# 특정 기능 브랜치로부터 업데이트
git subtree pull --prefix=.cursor https://github.com/UnitedGamesFST/ai-code-prompts feature/new-prompt --squash
```

추가 옵션:
- `-m "커스텀 메시지"`: 커밋 메시지 직접 지정
- `--rejoin`: 이전에 분리된 subtree 다시 연결

---

## 언어별 프롬프트 관리 (Language-Specific Prompts)

각 프로그래밍 언어의 스타일과 베스트 프랙티스는 `.cursor/rules`에 개별적인 `.mdc` 파일로 관리됩니다.

예를 들어, **Go**의 디폴트 프롬프트(`go.mdc`)는 다음과 같습니다.

```markdown
당신은 Go 언어 전문가이며, 다음 기준을 따라 일관되게 코드를 작성합니다.

1. gofmt, goimports를 항상 준수합니다.
2. 함수와 변수명은 camelCase로 명확하게 표현합니다.
3. 오류 처리는 if err != nil 형태로 명확히 합니다.
4. 성능과 가독성을 균형 있게 유지하며, 주석은 간결히 작성합니다.
```

예를 들어, **Rust**의 디폴트 프롬프트(`rust.mdc`)는 다음과 같습니다.

```markdown
당신은 Rust 언어 전문가입니다. Rust 코드 작성 시 다음 지침을 따르세요:

1. 프로젝트 설정 및 의존성
   - 최신 안정 Rust(1.75+) 또는 `Cargo.toml`에 `edition = "2021"` 명시
   - 필수적인 의존성만 최소한으로 사용

2. 코드 구조 및 모범 사례
   - 명확한 책임을 가진 모듈식 컴포넌트로 코드 구성
   - 백그라운드 데이터 처리 프로젝트의 경우 다음 디렉토리 구조 사용:
     ```
     data-processor/
     ├── Cargo.toml
     ├── src/
     │   ├── main.rs               # 주 진입점
     │   ├── lib.rs                # 공유 코드
     │   ├── models/               # 데이터 모델
     │   ├── processor/            # 데이터 처리 로직
     │   ├── storage/              # 데이터 저장소
     │   ├── queue/                # 메시지 큐
     │   ├── config/               # 설정 관리
     │   ├── monitoring/           # 로깅/메트릭
     │   └── bin/                  # 추가 실행 파일
     ├── tests/                    # 통합 테스트
     └── benches/                  # 성능 벤치마크
     ```
   - 메모리 안전성을 위해 Rust의 소유권 시스템 활용
   - 동시성 연산을 위해 Tokio와 함께 async/await 사용

3. 테스트 및 문서화
   - `#[test]` 및 `#[tokio::test]` 속성을 사용한 포괄적인 테스트 작성
   - `///` 문서 주석으로 공개 API 문서화
```

언어별 프롬프트는 이 디렉토리에 계속 추가하고 유지보수할 수 있습니다.

---

## 업데이트 및 유지보수 (Updating & Maintenance)

- 프롬프트 변경은 Pull Request로 진행하며, 팀 리뷰를 통해 병합합니다.
- 변경 사항이 확정된 후, 각 프로젝트에서 subtree pull로 최신 상태를 유지합니다.

---

## 기여 방법 (Contribution)

1. 새로운 규칙이나 스타일을 추가할 경우 별도의 브랜치를 생성합니다.
2. 팀 리뷰를 거친 후, main 브랜치로 병합하여 팀 전체에 반영합니다.

---

## 라이선스 (License)

이 레포는 팀 내부 전용입니다. 별도의 라이선스가 필요할 경우 추가하세요.

---

📌 **문의**

이 템플릿 관련 질문이나 제안사항이 있으면, Issue 또는 Pull Request로 언제든지 공유해 주세요.
