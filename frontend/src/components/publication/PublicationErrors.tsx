import { Link } from 'react-router'
import type { ApiError } from '#api/client'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Alert } from '#components/ui/alert'
import type { MissingField } from '#hooks/usePublication'
import { texts } from '../../texts'

export function PublicationErrors({
  missing = [],
  failure,
}: {
  missing?: MissingField[]
  failure?: ApiError
}) {
  const labels = texts.appearance.publication

  return (
    <>
      {missing.length > 0 && (
        <Alert variant="destructive">
          <p>{labels.missing}</p>
          <ul className="list-disc pl-5">
            {missing.map((field) => (
              <li key={field}>
                <Link to="/profile" className="underline underline-offset-4">
                  {labels.missingFields[field]}
                </Link>
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {failure && <ApiErrorMessage error={failure} />}
    </>
  )
}
