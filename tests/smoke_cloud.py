"""Opt-in end-to-end test. One embedding, one vector query and one chat completion."""
import logging
import re
import time
from datetime import datetime, timedelta, timezone

from netrag.config import SetupError, hosted
from netrag.runtime import runtime


def verify_trace(client, trace_id):
    if not trace_id or not re.fullmatch("[a-f0-9]{32}", trace_id):
        raise SetupError("The Langfuse callback did not produce a trace ID.")
    start = datetime.now(timezone.utc) - timedelta(minutes=10)
    for attempt in range(9):
        if attempt:
            time.sleep(3)
        try:
            records = client.api.observations.get_many(
                trace_id=trace_id, fields="core", from_start_time=start,
                to_start_time=datetime.now(timezone.utc))
        except Exception as exc:
            code = getattr(exc, "status_code", None)
            status = f"HTTP {code}" if isinstance(code, int) else type(exc).__name__
            raise SetupError(f"Langfuse observation lookup failed ({status}).") from None
        if any(obs.trace_id == trace_id and obs.type == "GENERATION" for obs in records.data):
            print("Verified the new synthetic generation in Langfuse.")
            return
    raise SetupError("Langfuse has not returned the test trace yet.")


def main():
    if not hosted():
        raise SystemExit("Select the cloud profile explicitly.")
    rt = runtime()
    try:
        question = "Who owns 172.20.4.37 and which site contains it?"
        if rt.trace:
            from langfuse.langchain import CallbackHandler
            if not rt.trace.auth_check():
                raise SetupError("Langfuse authentication failed.")
            callback = CallbackHandler()
            output = rt.workflow.invoke({"question": question}, config={"callbacks": [callback]})
            rt.trace.flush()
            verify_trace(rt.trace, callback.last_trace_id)
        else:
            output = rt.investigate(question)
        if output["answer_source"] != "OpenRouter":
            raise SystemExit(output.get("warning") or "No generated answer was returned.")
        answer = output["answer"]
        if not all(name.lower() in answer.lower() for name in ("Branch Network Ops", "Branch North")):
            raise SystemExit("The model response did not include both expected names.")
        citations = set(re.findall(r"\[([a-z0-9_-]+)\]", answer))
        if not {"team", "branch"} <= citations:
            raise SystemExit("The answer did not cite both ownership and site records.")
        print("Verified a generated OpenRouter answer with correct owner and site citations.")
        print("Langfuse tracing", "enabled" if rt.trace else "disabled")
    finally:
        rt.close()


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    try:
        main()
    except SetupError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Cloud smoke test failed. Run doctor to verify provider access.") from None
