# User Scripts Guide

이 디렉토리는 커스텀 스크립트 작성을 위한 예시 파일들을 제공합니다.

## 🚀 사용 방법

### 1. 스크립트 파일 복사
예시 파일을 `src/user-scripts/` 디렉토리로 복사하세요:

```bash
# 예시 스크립트 복사
cp src/user-scripts.example/script1.example.ts src/user-scripts/script1.ts
cp src/user-scripts.example/script2.example.ts src/user-scripts/script2.ts
cp src/user-scripts.example/script3.example.ts src/user-scripts/script3.ts
```

### 2. 스크립트 커스터마이징
복사한 파일들을 필요에 맞게 수정하세요.

### 3. 설정 파일 생성
YAML 설정 파일을 생성하세요:

```yaml
# config/my-script-config.yaml
testnet:
  package_id: "0x1234..."
  module: "my_module"
  function: "my_function"
  args: "arg1,arg2,arg3"
  type_args: "0x2::sui::SUI"
  recipient: "0xabcd..."
  object_id: "0x5678..."

mainnet:
  package_id: "0xabcd..."
  module: "production_module"
  function: "production_function"
  # ... 메인넷 전용 설정들
```

### 4. 스크립트 실행
```bash
# 스크립트 실행
blue script --number 1 --script-config ./config/my-script-config.yaml
blue script --number 2 --script-config ./config/my-script-config.yaml
blue script --number 3 --script-config ./config/my-script-config.yaml
```

## 📋 예시 스크립트들

### Script 1: Basic Move Call
- 단일 Move 함수 호출
- 기본적인 트랜잭션 블록 구성

### Script 2: Batch Operations  
- 여러 작업을 일괄 실행
- JSON 배열로 작업 목록 설정

### Script 3: Custom Transfer
- 전송 작업 전용 스크립트
- 필수 파라미터 검증 포함

## 🔧 스크립트 작성 가이드

### ScriptConfig 사용법
```typescript
// 값 가져오기 (없으면 undefined)
const value = config.get('key');

// 기본값과 함께 가져오기
const value = config.getOrDefault('key', 'default_value');

// 키 존재 여부 확인
if (config.has('key')) {
  // ...
}

// 모든 키 목록
const keys = config.keys();
```

### 배열 파싱
```typescript
// 콤마로 구분된 문자열을 배열로 변환
const argsStr = config.get('args');
const args = argsStr ? argsStr.split(',').map((arg: string) => arg.trim()) : [];
```

### Move 함수 호출
```typescript
// PTB에 Move 함수 호출 추가
await client.ptb.moveCall(packageId, module, func, args, typeArgs);
```

## 🔒 프라이빗 관리

`src/user-scripts/` 디렉토리는 `.gitignore`에 추가되어 있어 개인적인 스크립트들이 Git에 커밋되지 않습니다.

## 💡 팁

1. **네트워크별 설정**: YAML 파일에서 네트워크별로 다른 설정 가능
2. **에러 처리**: 필수 설정값 누락 시 적절한 에러 메시지 출력
3. **로깅**: 실행 과정을 명확하게 로그로 출력
4. **타입 안전성**: TypeScript를 활용한 타입 체크 