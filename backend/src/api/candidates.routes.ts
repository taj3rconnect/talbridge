import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';

export async function candidateRoutes(app: FastifyInstance) {
  app.get('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'candidate';
    const params = request.query as any;
    return connector.listCandidates(credentials, connection.id, params);
  });

  app.get('/search', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'candidate';
    const params = request.query as any;
    return connector.searchCandidates(credentials, connection.id, params);
  });

  app.get<{ Params: { id: string } }>('/:id', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'candidate';
    const candidate = await connector.getCandidate(credentials, connection.id, request.params.id);
    if (!candidate) throw Object.assign(new Error('Candidate not found'), { statusCode: 404 });
    return { data: candidate };
  });

  // Get candidate resumes: lists all resumes, fetches latest content
  app.get<{ Params: { id: string } }>('/:id/resume', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'candidate';
    try {
      // Step 1: Get list of resumes for this candidate
      const listResult = await connector.passthrough(credentials, connection.id, {
        method: 'GET',
        path: '/bi/CandidateResumesDetail',
        params: { candidateId: request.params.id },
      });

      const resumeList = listResult.body?.data || (Array.isArray(listResult.body) ? listResult.body : []);
      if (!resumeList.length) {
        return { data: { resumes: [], latest: null } };
      }

      // Step 2: Get the latest resume content
      const latestResumeId = resumeList[0]?.RESUMEID;
      if (!latestResumeId) {
        return { data: { resumes: resumeList, latest: null } };
      }

      const resumeResult = await connector.passthrough(credentials, connection.id, {
        method: 'GET',
        path: '/bi/ResumeDetail',
        params: { resumeId: latestResumeId },
      });

      const resumeData = resumeResult.body?.data?.[0] || resumeResult.body;

      return {
        data: {
          resumes: resumeList,
          latest: {
            filename: resumeData?.FILENAME || null,
            text: resumeData?.PLAINTEXT || null,
            resume_id: latestResumeId,
            updated_at: resumeList[0]?.DATEUPDATED || null,
          },
        },
      };
    } catch (err: any) {
      throw Object.assign(new Error(err.message || 'Resume fetch failed'), { statusCode: 500 });
    }
  });
}
