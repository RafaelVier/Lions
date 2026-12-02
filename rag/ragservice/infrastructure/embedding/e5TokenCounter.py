from threading import Lock

from ragservice.domain.port.tokenCounterPort import TokenCounterPort


class E5TokenCounter(TokenCounterPort):

    def __init__(self, tokenizer, lock: Lock | None = None):
        self.tokenizer = tokenizer
        self.lock = lock if lock is not None else Lock()

    def countTokens(self, texts: list[str]) -> list[int]:
        if not texts:
            return []
        with self.lock:
            encoded = self.tokenizer(texts, add_special_tokens=False)
        return [len(inputIds) for inputIds in encoded["input_ids"]]
